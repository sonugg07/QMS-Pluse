// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title QmsStrategyVault
 * @notice Minimal time-locked native QMS strategy vault with a pre-funded fixed reward pool.
 *         Never mints tokens and never promises rewards beyond the funded rewardPoolBalance.
 */
contract QmsStrategyVault {
    struct StrategyLock {
        address owner;
        uint256 principal;
        uint256 lockDuration;
        uint64 startedAt;
        uint64 unlockAt;
        uint256 allocatedReward;
        bool withdrawn;
        string termsHash;
    }

    address public immutable treasuryOwner;
    uint256 public rewardPoolBalance;
    uint256 public rewardBpsPer30Days; // e.g. 50 = 0.50% per 30 days, capped & funded only
    uint256 public nextStrategyId = 1;
    uint256 private _locked = 1;

    mapping(uint256 => StrategyLock) public strategies;
    mapping(address => uint256[]) private _ownerStrategyIds;
    mapping(bytes32 => bool) public usedClientNonces;

    event RewardPoolFunded(address indexed funder, uint256 amount);
    event StrategyCreated(
        uint256 indexed strategyId,
        address indexed owner,
        uint256 principal,
        uint256 allocatedReward,
        uint64 unlockAt,
        string termsHash
    );
    event StrategyWithdrawn(
        uint256 indexed strategyId,
        address indexed owner,
        uint256 principal,
        uint256 rewardPaid
    );

    error ReentrancyGuard();
    error ZeroAmount();
    error InvalidDuration();
    error DuplicateDepositNonce();
    error NotStrategyOwner();
    error AlreadyWithdrawn();
    error LockPeriodActive();
    error TransferFailed();

    modifier nonReentrant() {
        if (_locked != 1) revert ReentrancyGuard();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(uint256 initialRewardBpsPer30Days) {
        treasuryOwner = msg.sender;
        rewardBpsPer30Days = initialRewardBpsPer30Days;
    }

    function fundRewardPool() external payable {
        if (msg.value == 0) revert ZeroAmount();
        rewardPoolBalance += msg.value;
        emit RewardPoolFunded(msg.sender, msg.value);
    }

    function previewReward(uint256 principal, uint256 lockDurationSeconds)
        public
        view
        returns (uint256)
    {
        if (principal == 0 || lockDurationSeconds == 0 || rewardBpsPer30Days == 0) {
            return 0;
        }
        uint256 computed = (principal * rewardBpsPer30Days * lockDurationSeconds) /
            (10_000 * 30 days);
        return computed <= rewardPoolBalance ? computed : rewardPoolBalance;
    }

    function createStrategy(
        uint256 lockDurationSeconds,
        string calldata termsHash,
        bytes32 clientNonce
    ) external payable nonReentrant returns (uint256 strategyId) {
        if (msg.value == 0) revert ZeroAmount();
        if (lockDurationSeconds < 1 days || lockDurationSeconds > 365 days) {
            revert InvalidDuration();
        }
        if (usedClientNonces[clientNonce]) revert DuplicateDepositNonce();
        usedClientNonces[clientNonce] = true;

        uint256 reward = previewReward(msg.value, lockDurationSeconds);
        if (reward > 0) {
            rewardPoolBalance -= reward;
        }

        uint64 start = uint64(block.timestamp);
        uint64 unlock = uint64(block.timestamp + lockDurationSeconds);
        strategyId = nextStrategyId++;

        strategies[strategyId] = StrategyLock({
            owner: msg.sender,
            principal: msg.value,
            lockDuration: lockDurationSeconds,
            startedAt: start,
            unlockAt: unlock,
            allocatedReward: reward,
            withdrawn: false,
            termsHash: termsHash
        });
        _ownerStrategyIds[msg.sender].push(strategyId);

        emit StrategyCreated(
            strategyId,
            msg.sender,
            msg.value,
            reward,
            unlock,
            termsHash
        );
    }

    function withdrawStrategy(uint256 strategyId) external nonReentrant {
        StrategyLock storage s = strategies[strategyId];
        if (s.owner != msg.sender) revert NotStrategyOwner();
        if (s.withdrawn) revert AlreadyWithdrawn();
        if (block.timestamp < s.unlockAt) revert LockPeriodActive();

        s.withdrawn = true;
        uint256 totalPayout = s.principal + s.allocatedReward;

        (bool ok, ) = payable(msg.sender).call{value: totalPayout}("");
        if (!ok) revert TransferFailed();

        emit StrategyWithdrawn(
            strategyId,
            msg.sender,
            s.principal,
            s.allocatedReward
        );
    }

    function getOwnerStrategyIds(address owner)
        external
        view
        returns (uint256[] memory)
    {
        return _ownerStrategyIds[owner];
    }
}
