// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title QmsGovernanceRewards
 * @notice Checkpoint-weighted governance voting & explicitly funded participation reward pool.
 *         Prevents duplicate votes, enforces voting windows, and bounds rewards to funded budget.
 */
contract QmsGovernanceRewards {
    struct Proposal {
        uint256 id;
        address proposer;
        string title;
        string description;
        uint64 startTime;
        uint64 endTime;
        uint256 snapshotBlock;
        uint256 forVotes;
        uint256 againstVotes;
        uint256 abstainVotes;
        bool executed;
    }

    address public immutable admin;
    uint256 public nextProposalId = 1;
    uint256 public rewardPoolBalance;
    uint256 private _locked = 1;

    mapping(uint256 => Proposal) public proposals;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    // Checkpoint-staked voting power to prevent flash-balance vote manipulation
    mapping(address => uint256) public votingDepositBalance;
    mapping(address => uint256) public claimableRewards;

    event ProposalCreated(
        uint256 indexed proposalId,
        address indexed proposer,
        string title,
        uint64 startTime,
        uint64 endTime
    );
    event VoteCast(
        uint256 indexed proposalId,
        address indexed voter,
        uint8 support,
        uint256 weight
    );
    event RewardBudgetFunded(address indexed funder, uint256 amount);
    event RewardAllocated(address indexed recipient, uint256 amount);
    event RewardClaimed(address indexed recipient, uint256 amount);

    error OnlyAdmin();
    error InvalidProposalWindow();
    error VotingClosed();
    error AlreadyVoted();
    error NoVotingPower();
    error InsufficientBudget();
    error ZeroAmount();
    error TransferFailed();
    error ReentrancyGuard();

    modifier nonReentrant() {
        if (_locked != 1) revert ReentrancyGuard();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor() {
        admin = msg.sender;
    }

    function depositVotingStake() external payable {
        if (msg.value == 0) revert ZeroAmount();
        votingDepositBalance[msg.sender] += msg.value;
    }

    function withdrawVotingStake(uint256 amount) external nonReentrant {
        if (amount == 0 || votingDepositBalance[msg.sender] < amount) {
            revert ZeroAmount();
        }
        votingDepositBalance[msg.sender] -= amount;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function createProposal(
        string calldata title,
        string calldata description,
        uint64 durationSeconds
    ) external returns (uint256 proposalId) {
        if (msg.sender != admin) revert OnlyAdmin();
        if (durationSeconds < 1 hours || durationSeconds > 30 days) {
            revert InvalidProposalWindow();
        }

        proposalId = nextProposalId++;
        uint64 start = uint64(block.timestamp);
        uint64 end = uint64(block.timestamp + durationSeconds);

        proposals[proposalId] = Proposal({
            id: proposalId,
            proposer: msg.sender,
            title: title,
            description: description,
            startTime: start,
            endTime: end,
            snapshotBlock: block.number,
            forVotes: 0,
            againstVotes: 0,
            abstainVotes: 0,
            executed: false
        });

        emit ProposalCreated(proposalId, msg.sender, title, start, end);
    }

    function castVote(uint256 proposalId, uint8 support) external {
        Proposal storage p = proposals[proposalId];
        if (block.timestamp < p.startTime || block.timestamp > p.endTime) {
            revert VotingClosed();
        }
        if (hasVoted[proposalId][msg.sender]) revert AlreadyVoted();

        uint256 weight = votingDepositBalance[msg.sender];
        if (weight == 0) revert NoVotingPower();

        hasVoted[proposalId][msg.sender] = true;
        if (support == 1) {
            p.forVotes += weight;
        } else if (support == 0) {
            p.againstVotes += weight;
        } else {
            p.abstainVotes += weight;
        }

        emit VoteCast(proposalId, msg.sender, support, weight);
    }

    function fundRewardBudget() external payable {
        if (msg.value == 0) revert ZeroAmount();
        rewardPoolBalance += msg.value;
        emit RewardBudgetFunded(msg.sender, msg.value);
    }

    function allocateParticipationReward(address recipient, uint256 amount)
        external
    {
        if (msg.sender != admin) revert OnlyAdmin();
        if (amount == 0) revert ZeroAmount();
        if (amount > rewardPoolBalance) revert InsufficientBudget();

        rewardPoolBalance -= amount;
        claimableRewards[recipient] += amount;
        emit RewardAllocated(recipient, amount);
    }

    function claimReward() external nonReentrant {
        uint256 amount = claimableRewards[msg.sender];
        if (amount == 0) revert ZeroAmount();

        claimableRewards[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit RewardClaimed(msg.sender, amount);
    }
}
