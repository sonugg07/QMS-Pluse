// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title QmsGroupSplit
 * @notice On-chain Group Split registry and native QMS settlement contract for QMS Pulse.
 * @dev This contract handles multi-party bill splitting and settlement verification only.
 *      It is not an official QMS PoUW marketplace contract.
 */
contract QmsGroupSplit {
    uint256 public constant MAX_PARTICIPANTS = 50;

    struct Bill {
        address creator;
        address recipient;
        uint256 totalAmount;
        uint256 collectedAmount;
        uint256 participantCount;
        uint256 paidCount;
        uint256 createdAt;
        bytes32 externalRef;
        string title;
        bool cancelled;
        bool settled;
    }

    struct ParticipantState {
        uint256 share;
        uint256 paidAmount;
        uint256 paidAt;
        bytes32 paymentRef;
        bool paid;
    }

    uint256 private _locked = 1;
    uint256 public nextBillId = 1;

    mapping(uint256 => Bill) private _bills;
    mapping(uint256 => address[]) private _billParticipants;
    mapping(uint256 => mapping(address => ParticipantState)) private _participantStates;
    mapping(bytes32 => bool) public usedPaymentRefs;

    event BillCreated(
        uint256 indexed billId,
        address indexed creator,
        address indexed recipient,
        uint256 totalAmount,
        uint256 participantCount,
        bytes32 externalRef
    );

    event SharePaid(
        uint256 indexed billId,
        address indexed participant,
        uint256 amount,
        bytes32 paymentRef
    );

    event BillSettled(
        uint256 indexed billId,
        address indexed recipient,
        uint256 totalAmount
    );

    event BillCancelled(uint256 indexed billId, address indexed creator);

    error ReentrancyDetected();
    error InvalidRecipient();
    error InvalidParticipantCount();
    error InvalidParticipantAddress();
    error DuplicateParticipant(address participant);
    error InvalidShareAmount();
    error EmptyTitle();
    error BillNotFound();
    error BillAlreadyCancelled();
    error BillAlreadySettled();
    error BillHasPayments();
    error UnauthorizedCreator();
    error NotBillParticipant();
    error ShareAlreadyPaid();
    error IncorrectPaymentAmount(uint256 expected, uint256 actual);
    error DuplicatePaymentReference(bytes32 paymentRef);
    error NativeTransferFailed();

    modifier nonReentrant() {
        if (_locked != 1) revert ReentrancyDetected();
        _locked = 2;
        _;
        _locked = 1;
    }

    function createBill(
        address recipient,
        address[] calldata participants,
        uint256[] calldata shares,
        string calldata title,
        bytes32 externalRef
    ) external returns (uint256 billId) {
        if (recipient == address(0)) revert InvalidRecipient();
        if (bytes(title).length == 0) revert EmptyTitle();

        uint256 len = participants.length;
        if (len < 2 || len > MAX_PARTICIPANTS || len != shares.length) {
            revert InvalidParticipantCount();
        }

        billId = nextBillId++;
        uint256 totalAmount = 0;

        for (uint256 i = 0; i < len; ) {
            address p = participants[i];
            uint256 share = shares[i];

            if (p == address(0)) revert InvalidParticipantAddress();
            if (share == 0) revert InvalidShareAmount();
            if (_participantStates[billId][p].share != 0) {
                revert DuplicateParticipant(p);
            }

            _participantStates[billId][p] = ParticipantState({
                share: share,
                paidAmount: 0,
                paidAt: 0,
                paymentRef: bytes32(0),
                paid: false
            });
            _billParticipants[billId].push(p);

            totalAmount += share;
            unchecked {
                ++i;
            }
        }

        _bills[billId] = Bill({
            creator: msg.sender,
            recipient: recipient,
            totalAmount: totalAmount,
            collectedAmount: 0,
            participantCount: len,
            paidCount: 0,
            createdAt: block.timestamp,
            externalRef: externalRef,
            title: title,
            cancelled: false,
            settled: false
        });

        emit BillCreated(
            billId,
            msg.sender,
            recipient,
            totalAmount,
            len,
            externalRef
        );
    }

    function payShare(
        uint256 billId,
        bytes32 paymentRef
    ) external payable nonReentrant {
        Bill storage bill = _bills[billId];
        if (bill.creator == address(0)) revert BillNotFound();
        if (bill.cancelled) revert BillAlreadyCancelled();
        if (bill.settled) revert BillAlreadySettled();

        ParticipantState storage state = _participantStates[billId][msg.sender];
        if (state.share == 0) revert NotBillParticipant();
        if (state.paid) revert ShareAlreadyPaid();
        if (msg.value != state.share) {
            revert IncorrectPaymentAmount(state.share, msg.value);
        }

        if (paymentRef != bytes32(0)) {
            if (usedPaymentRefs[paymentRef]) {
                revert DuplicatePaymentReference(paymentRef);
            }
            usedPaymentRefs[paymentRef] = true;
        }

        state.paid = true;
        state.paidAmount = msg.value;
        state.paidAt = block.timestamp;
        state.paymentRef = paymentRef;

        bill.collectedAmount += msg.value;
        bill.paidCount += 1;

        bool nowSettled = bill.paidCount == bill.participantCount;
        if (nowSettled) {
            bill.settled = true;
        }

        emit SharePaid(billId, msg.sender, msg.value, paymentRef);
        if (nowSettled) {
            emit BillSettled(billId, bill.recipient, bill.totalAmount);
        }

        (bool sent, ) = payable(bill.recipient).call{value: msg.value}("");
        if (!sent) revert NativeTransferFailed();
    }

    function cancelBill(uint256 billId) external {
        Bill storage bill = _bills[billId];
        if (bill.creator == address(0)) revert BillNotFound();
        if (msg.sender != bill.creator) revert UnauthorizedCreator();
        if (bill.cancelled) revert BillAlreadyCancelled();
        if (bill.settled) revert BillAlreadySettled();
        if (bill.collectedAmount > 0) revert BillHasPayments();

        bill.cancelled = true;
        emit BillCancelled(billId, msg.sender);
    }

    function getBill(uint256 billId) external view returns (Bill memory) {
        if (_bills[billId].creator == address(0)) revert BillNotFound();
        return _bills[billId];
    }

    function getParticipant(
        uint256 billId,
        address participant
    ) external view returns (ParticipantState memory) {
        if (_bills[billId].creator == address(0)) revert BillNotFound();
        return _participantStates[billId][participant];
    }

    function getBillParticipants(
        uint256 billId
    ) external view returns (address[] memory) {
        if (_bills[billId].creator == address(0)) revert BillNotFound();
        return _billParticipants[billId];
    }

    function remainingBalance(uint256 billId) external view returns (uint256) {
        if (_bills[billId].creator == address(0)) revert BillNotFound();
        Bill storage bill = _bills[billId];
        return bill.totalAmount - bill.collectedAmount;
    }
}
