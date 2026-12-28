// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Minimal {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

/**
 * @title QmsMemoEscrow (v2)
 * @notice On-chain Encrypted Memo registry & multi-token payment escrow for QMS Testnet.
 *         - Stores only AES-256-GCM ciphertext envelopes and double-hashed access-code commitments;
 *           NEVER stores plaintext messages or raw one-time access codes on-chain or in events.
 *         - Enforces atomic single-use access-code redemption on-chain (`redeemAccessCode`).
 *         - Supports native QMS (token == address(0)) and standard ERC-20 tokens.
 *         - Rejects fee-on-transfer / deflationary tokens via exact balance-delta checks.
 *         - Separates escrow claim authorization (recipient only) from expired refunds (sender only).
 */
contract QmsMemoEscrow {
    enum PaymentStatus {
        NONE,
        LOCKED,
        CLAIMED,
        REFUNDED
    }

    struct MemoEscrow {
        address sender;
        address recipient;
        address token;
        uint256 amount;
        uint64 createdAt;
        uint64 expiresAt;
        uint64 claimedAt;
        bytes32 ciphertextHash;
        bytes32 accessCodeCommitment;
        bool hasPayment;
        PaymentStatus paymentStatus;
        bool codeRedeemed;
        uint64 redeemedAt;
    }

    uint256 private constant MAX_ENVELOPE_BYTES = 4096;
    uint256 private _locked = 1;

    mapping(bytes32 => MemoEscrow) public memos;
    mapping(bytes32 => bytes) private _encryptedEnvelopes;
    mapping(address => bytes32[]) private _senderMemoIds;
    mapping(address => bytes32[]) private _recipientMemoIds;
    bytes32[] private _allMemoIds;

    event MemoCreated(
        bytes32 indexed memoId,
        address indexed sender,
        address indexed recipient,
        address token,
        uint256 amount,
        uint64 expiresAt,
        bytes32 ciphertextHash,
        bool hasPayment
    );

    event AccessCodeRedeemed(
        bytes32 indexed memoId,
        address indexed recipient,
        uint64 redeemedAt
    );

    event PaymentClaimed(
        bytes32 indexed memoId,
        address indexed recipient,
        address token,
        uint256 amount,
        uint64 claimedAt
    );

    event PaymentRefunded(
        bytes32 indexed memoId,
        address indexed sender,
        address token,
        uint256 amount,
        uint64 refundedAt
    );

    error ReentrancyGuard();
    error InvalidRecipient();
    error SelfTransferNotAllowed();
    error MemoAlreadyExists();
    error InvalidCiphertextHash();
    error EnvelopeTooLarge();
    error InvalidExpiry();
    error InvalidPaymentAmount();
    error NativeValueMismatch();
    error FeeOnTransferUnsupported();
    error MemoNotFound();
    error NoPaymentAttached();
    error PaymentNotLocked();
    error UnauthorizedRecipient();
    error UnauthorizedSender();
    error AccessCodeAlreadyUsed();
    error AccessCodeExpired();
    error InvalidAccessCode();
    error EscrowExpired();
    error EscrowNotExpired();
    error TransferFailed();

    modifier nonReentrant() {
        if (_locked != 1) revert ReentrancyGuard();
        _locked = 2;
        _;
        _locked = 1;
    }

    function protocolVersion() external pure returns (uint8) {
        return 2;
    }

    /**
     * @notice Registers an encrypted memo on-chain and optionally locks native QMS or ERC-20 escrow funds.
     * @param memoId Unique 32-byte memo identifier generated client-side.
     * @param recipient Authorized recipient wallet address (cannot be zero or msg.sender).
     * @param token Token contract address (address(0) for native QMS escrow or memo-only).
     * @param amount Token/QMS amount in base units (0 when hasPayment is false).
     * @param expiresAt Optional Unix expiration timestamp (0 for no expiration).
     * @param ciphertextHash Keccak256 digest of encrypted memo ciphertext + metadata.
     * @param accessCodeCommitment keccak256(abi.encodePacked(redeemCommitment)) — never raw code.
     * @param hasPayment Whether an escrow payment is attached to this memo.
     * @param encryptedEnvelope AES-256-GCM ciphertext envelope JSON bytes (never plaintext).
     */
    function createMemo(
        bytes32 memoId,
        address recipient,
        address token,
        uint256 amount,
        uint64 expiresAt,
        bytes32 ciphertextHash,
        bytes32 accessCodeCommitment,
        bool hasPayment,
        bytes calldata encryptedEnvelope
    ) external payable nonReentrant {
        if (recipient == address(0)) revert InvalidRecipient();
        if (recipient == msg.sender) revert SelfTransferNotAllowed();
        if (memos[memoId].sender != address(0)) revert MemoAlreadyExists();
        if (ciphertextHash == bytes32(0)) revert InvalidCiphertextHash();
        if (encryptedEnvelope.length > MAX_ENVELOPE_BYTES) revert EnvelopeTooLarge();
        if (expiresAt != 0 && expiresAt <= block.timestamp) revert InvalidExpiry();

        uint256 settledAmount = 0;

        if (hasPayment) {
            if (amount == 0) revert InvalidPaymentAmount();

            if (token == address(0)) {
                if (msg.value != amount) revert NativeValueMismatch();
                settledAmount = msg.value;
            } else {
                if (msg.value != 0) revert NativeValueMismatch();
                uint256 beforeBal = IERC20Minimal(token).balanceOf(address(this));
                _safeTransferFrom(token, msg.sender, address(this), amount);
                uint256 afterBal = IERC20Minimal(token).balanceOf(address(this));
                uint256 received = afterBal - beforeBal;
                if (received != amount) revert FeeOnTransferUnsupported();
                settledAmount = received;
            }
        } else {
            if (msg.value != 0 || amount != 0) revert NativeValueMismatch();
        }

        memos[memoId] = MemoEscrow({
            sender: msg.sender,
            recipient: recipient,
            token: token,
            amount: settledAmount,
            createdAt: uint64(block.timestamp),
            expiresAt: expiresAt,
            claimedAt: 0,
            ciphertextHash: ciphertextHash,
            accessCodeCommitment: accessCodeCommitment,
            hasPayment: hasPayment,
            paymentStatus: hasPayment ? PaymentStatus.LOCKED : PaymentStatus.NONE,
            codeRedeemed: false,
            redeemedAt: 0
        });

        if (encryptedEnvelope.length > 0) {
            _encryptedEnvelopes[memoId] = encryptedEnvelope;
        }

        _senderMemoIds[msg.sender].push(memoId);
        _recipientMemoIds[recipient].push(memoId);
        _allMemoIds.push(memoId);

        emit MemoCreated(
            memoId,
            msg.sender,
            recipient,
            token,
            settledAmount,
            expiresAt,
            ciphertextHash,
            hasPayment
        );
    }

    /**
     * @notice Atomically verifies and marks a one-time access code as USED on-chain.
     *         Only callable by the authorized recipient with the valid preimage commitment.
     *         Invalid codes, wrong wallets, or expired memos revert without marking used.
     */
    function redeemAccessCode(bytes32 memoId, bytes32 redeemCommitment)
        external
        nonReentrant
    {
        MemoEscrow storage m = memos[memoId];
        if (m.sender == address(0)) revert MemoNotFound();
        if (msg.sender != m.recipient) revert UnauthorizedRecipient();
        if (m.codeRedeemed) revert AccessCodeAlreadyUsed();
        if (m.expiresAt != 0 && block.timestamp > m.expiresAt) revert AccessCodeExpired();
        if (keccak256(abi.encodePacked(redeemCommitment)) != m.accessCodeCommitment) {
            revert InvalidAccessCode();
        }

        uint64 ts = uint64(block.timestamp);
        m.codeRedeemed = true;
        m.redeemedAt = ts;

        emit AccessCodeRedeemed(memoId, msg.sender, ts);
    }

    /**
     * @notice Claims locked escrow funds. Only callable by the authorized recipient before expiry.
     */
    function claimPayment(bytes32 memoId) external nonReentrant {
        MemoEscrow storage m = memos[memoId];
        if (m.sender == address(0)) revert MemoNotFound();
        if (!m.hasPayment) revert NoPaymentAttached();
        if (m.paymentStatus != PaymentStatus.LOCKED) revert PaymentNotLocked();
        if (msg.sender != m.recipient) revert UnauthorizedRecipient();
        if (m.expiresAt != 0 && block.timestamp > m.expiresAt) revert EscrowExpired();

        uint256 payout = m.amount;
        address token = m.token;
        address recipient = m.recipient;
        uint64 ts = uint64(block.timestamp);

        m.paymentStatus = PaymentStatus.CLAIMED;
        m.claimedAt = ts;

        if (token == address(0)) {
            (bool ok, ) = payable(recipient).call{value: payout}("");
            if (!ok) revert TransferFailed();
        } else {
            _safeTransfer(token, recipient, payout);
        }

        emit PaymentClaimed(memoId, recipient, token, payout, ts);
    }

    /**
     * @notice Refunds an expired, unclaimed escrow payment back to the original sender.
     */
    function refundExpiredPayment(bytes32 memoId) external nonReentrant {
        MemoEscrow storage m = memos[memoId];
        if (m.sender == address(0)) revert MemoNotFound();
        if (!m.hasPayment) revert NoPaymentAttached();
        if (m.paymentStatus != PaymentStatus.LOCKED) revert PaymentNotLocked();
        if (msg.sender != m.sender) revert UnauthorizedSender();
        if (m.expiresAt == 0 || block.timestamp <= m.expiresAt) revert EscrowNotExpired();

        uint256 refundAmount = m.amount;
        address token = m.token;
        address sender = m.sender;
        uint64 ts = uint64(block.timestamp);

        m.paymentStatus = PaymentStatus.REFUNDED;
        m.claimedAt = ts;

        if (token == address(0)) {
            (bool ok, ) = payable(sender).call{value: refundAmount}("");
            if (!ok) revert TransferFailed();
        } else {
            _safeTransfer(token, sender, refundAmount);
        }

        emit PaymentRefunded(memoId, sender, token, refundAmount, ts);
    }

    function getMemo(bytes32 memoId) external view returns (MemoEscrow memory) {
        return memos[memoId];
    }

    function getEncryptedEnvelope(bytes32 memoId) external view returns (bytes memory) {
        return _encryptedEnvelopes[memoId];
    }

    /**
     * @notice Returns effective status code:
     *         0 = NONE, 1 = LOCKED, 2 = CLAIMED, 3 = EXPIRED, 4 = REFUNDED
     */
    function getEffectiveStatus(bytes32 memoId) external view returns (uint8) {
        MemoEscrow memory m = memos[memoId];
        if (m.sender == address(0) || !m.hasPayment) return 0;
        if (m.paymentStatus == PaymentStatus.CLAIMED) return 2;
        if (m.paymentStatus == PaymentStatus.REFUNDED) return 4;
        if (m.paymentStatus == PaymentStatus.LOCKED) {
            if (m.expiresAt != 0 && block.timestamp > m.expiresAt) return 3;
            return 1;
        }
        return 0;
    }

    function getMemoIdsCount() external view returns (uint256) {
        return _allMemoIds.length;
    }

    function getMemoIdsSlice(uint256 offset, uint256 limit)
        external
        view
        returns (bytes32[] memory slice)
    {
        uint256 total = _allMemoIds.length;
        if (offset >= total || limit == 0) {
            return new bytes32[](0);
        }
        uint256 end = offset + limit;
        if (end > total) end = total;
        uint256 len = end - offset;
        slice = new bytes32[](len);
        for (uint256 i = 0; i < len; i++) {
            slice[i] = _allMemoIds[total - 1 - (offset + i)];
        }
    }

    function getSenderMemoIds(address sender) external view returns (bytes32[] memory) {
        return _senderMemoIds[sender];
    }

    function getRecipientMemoIds(address recipient) external view returns (bytes32[] memory) {
        return _recipientMemoIds[recipient];
    }

    function _safeTransfer(address token, address to, uint256 value) private {
        (bool success, bytes memory data) = token.call(
            abi.encodeWithSelector(IERC20Minimal.transfer.selector, to, value)
        );
        if (!success || (data.length != 0 && !abi.decode(data, (bool)))) {
            revert TransferFailed();
        }
    }

    function _safeTransferFrom(
        address token,
        address from,
        address to,
        uint256 value
    ) private {
        (bool success, bytes memory data) = token.call(
            abi.encodeWithSelector(
                IERC20Minimal.transferFrom.selector,
                from,
                to,
                value
            )
        );
        if (!success || (data.length != 0 && !abi.decode(data, (bool)))) {
            revert TransferFailed();
        }
    }
}
