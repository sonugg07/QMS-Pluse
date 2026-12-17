// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {QmsGroupSplit} from "../src/QmsGroupSplit.sol";

interface Vm {
    function prank(address msgSender) external;
    function deal(address who, uint256 newBalance) external;
    function expectRevert(bytes4 revertData) external;
    function expectRevert(bytes calldata revertData) external;
    function expectEmit(bool checkTopic1, bool checkTopic2, bool checkTopic3, bool checkData) external;
    function assume(bool condition) external;
}

contract ReentrantRecipient {
    QmsGroupSplit public immutable target;
    uint256 public billId;
    bool public attackSucceeded;

    constructor(QmsGroupSplit _target) {
        target = _target;
    }

    function setBillId(uint256 _billId) external {
        billId = _billId;
    }

    receive() external payable {
        // Attempt reentrancy back into payShare
        (bool ok, ) = address(target).call{value: msg.value}(
            abi.encodeWithSelector(
                target.payShare.selector,
                billId,
                keccak256("reenter")
            )
        );
        attackSucceeded = ok;
    }
}

contract QmsGroupSplitTest {
    Vm private constant vm =
        Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    QmsGroupSplit private split;

    address private creator = address(0x1001);
    address private recipient = address(0x2002);
    address private alice = address(0x3003);
    address private bob = address(0x4004);
    address private carol = address(0x5005);
    address private outsider = address(0x6006);

    function setUp() public {
        split = new QmsGroupSplit();
        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
        vm.deal(carol, 100 ether);
        vm.deal(outsider, 100 ether);
    }

    function _createStandardEqualBill() internal returns (uint256) {
        address[] memory parts = new address[](3);
        parts[0] = alice;
        parts[1] = bob;
        parts[2] = carol;

        uint256[] memory shares = new uint256[](3);
        shares[0] = 1 ether;
        shares[1] = 1 ether;
        shares[2] = 1 ether;

        vm.prank(creator);
        return
            split.createBill(
                recipient,
                parts,
                shares,
                "Dinner Split",
                keccak256("bill-equal-1")
            );
    }

    function test_EqualSplitAndFullSettlement() public {
        uint256 billId = _createStandardEqualBill();

        QmsGroupSplit.Bill memory bill = split.getBill(billId);
        require(bill.totalAmount == 3 ether, "total mismatch");
        require(bill.participantCount == 3, "count mismatch");
        require(split.remainingBalance(billId) == 3 ether, "remaining mismatch");

        uint256 recipientBefore = recipient.balance;

        // Partial payment 1: Alice
        vm.prank(alice);
        split.payShare{value: 1 ether}(billId, keccak256("ref-alice"));
        require(split.remainingBalance(billId) == 2 ether, "remaining after 1");

        // Partial payment 2: Bob
        vm.prank(bob);
        split.payShare{value: 1 ether}(billId, keccak256("ref-bob"));
        require(split.remainingBalance(billId) == 1 ether, "remaining after 2");
        require(!split.getBill(billId).settled, "should not be settled yet");

        // Final payment 3: Carol
        vm.expectEmit(true, true, false, true);
        emit QmsGroupSplit.BillSettled(billId, recipient, 3 ether);
        vm.prank(carol);
        split.payShare{value: 1 ether}(billId, keccak256("ref-carol"));

        QmsGroupSplit.Bill memory settledBill = split.getBill(billId);
        require(settledBill.settled, "bill should be settled");
        require(settledBill.collectedAmount == 3 ether, "collected mismatch");
        require(split.remainingBalance(billId) == 0, "remaining must be zero");
        require(recipient.balance == recipientBefore + 3 ether, "recipient payout mismatch");
    }

    function test_CustomSplit() public {
        address[] memory parts = new address[](2);
        parts[0] = alice;
        parts[1] = bob;

        uint256[] memory shares = new uint256[](2);
        shares[0] = 0.75 ether;
        shares[1] = 1.25 ether;

        vm.prank(creator);
        uint256 billId = split.createBill(
            recipient,
            parts,
            shares,
            "Node Hosting",
            keccak256("bill-custom-1")
        );

        require(split.getBill(billId).totalAmount == 2 ether, "custom total mismatch");

        vm.prank(alice);
        split.payShare{value: 0.75 ether}(billId, keccak256("custom-a"));
        vm.prank(bob);
        split.payShare{value: 1.25 ether}(billId, keccak256("custom-b"));

        require(split.getBill(billId).settled, "custom bill not settled");
    }

    function test_RevertInvalidParticipantsAndInputs() public {
        address[] memory onePart = new address[](1);
        onePart[0] = alice;
        uint256[] memory oneShare = new uint256[](1);
        oneShare[0] = 1 ether;

        vm.expectRevert(QmsGroupSplit.InvalidParticipantCount.selector);
        split.createBill(recipient, onePart, oneShare, "Too Few", bytes32(0));

        address[] memory dupParts = new address[](2);
        dupParts[0] = alice;
        dupParts[1] = alice;
        uint256[] memory twoShares = new uint256[](2);
        twoShares[0] = 1 ether;
        twoShares[1] = 1 ether;

        vm.expectRevert(
            abi.encodeWithSelector(
                QmsGroupSplit.DuplicateParticipant.selector,
                alice
            )
        );
        split.createBill(recipient, dupParts, twoShares, "Duplicate", bytes32(0));

        address[] memory zeroParts = new address[](2);
        zeroParts[0] = alice;
        zeroParts[1] = address(0);
        vm.expectRevert(QmsGroupSplit.InvalidParticipantAddress.selector);
        split.createBill(recipient, zeroParts, twoShares, "Zero", bytes32(0));

        address[] memory validParts = new address[](2);
        validParts[0] = alice;
        validParts[1] = bob;
        vm.expectRevert(QmsGroupSplit.InvalidRecipient.selector);
        split.createBill(address(0), validParts, twoShares, "Bad Recip", bytes32(0));

        vm.expectRevert(QmsGroupSplit.EmptyTitle.selector);
        split.createBill(recipient, validParts, twoShares, "", bytes32(0));
    }

    function test_RevertDuplicateContributionAndNonParticipant() public {
        uint256 billId = _createStandardEqualBill();

        vm.prank(outsider);
        vm.expectRevert(QmsGroupSplit.NotBillParticipant.selector);
        split.payShare{value: 1 ether}(billId, keccak256("outsider"));

        vm.prank(alice);
        split.payShare{value: 1 ether}(billId, keccak256("alice-once"));

        vm.prank(alice);
        vm.expectRevert(QmsGroupSplit.ShareAlreadyPaid.selector);
        split.payShare{value: 1 ether}(billId, keccak256("alice-twice"));

        // Duplicate payment reference across participants must revert
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(
                QmsGroupSplit.DuplicatePaymentReference.selector,
                keccak256("alice-once")
            )
        );
        split.payShare{value: 1 ether}(billId, keccak256("alice-once"));
    }

    function test_RevertWrongPaymentAmount() public {
        uint256 billId = _createStandardEqualBill();
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                QmsGroupSplit.IncorrectPaymentAmount.selector,
                1 ether,
                0.5 ether
            )
        );
        split.payShare{value: 0.5 ether}(billId, bytes32(0));
    }

    function test_CancelBillAccessControl() public {
        uint256 billId = _createStandardEqualBill();

        vm.prank(outsider);
        vm.expectRevert(QmsGroupSplit.UnauthorizedCreator.selector);
        split.cancelBill(billId);

        vm.prank(creator);
        split.cancelBill(billId);
        require(split.getBill(billId).cancelled, "should be cancelled");

        vm.prank(alice);
        vm.expectRevert(QmsGroupSplit.BillAlreadyCancelled.selector);
        split.payShare{value: 1 ether}(billId, bytes32(0));
    }

    function test_CannotCancelAfterPartialPayment() public {
        uint256 billId = _createStandardEqualBill();
        vm.prank(alice);
        split.payShare{value: 1 ether}(billId, bytes32(0));

        vm.prank(creator);
        vm.expectRevert(QmsGroupSplit.BillHasPayments.selector);
        split.cancelBill(billId);
    }

    function test_ReentrancyGuardBlocksReentrantRecipient() public {
        ReentrantRecipient attacker = new ReentrantRecipient(split);
        vm.deal(address(attacker), 10 ether);

        address[] memory parts = new address[](2);
        parts[0] = address(attacker);
        parts[1] = bob;
        uint256[] memory shares = new uint256[](2);
        shares[0] = 1 ether;
        shares[1] = 1 ether;

        vm.prank(creator);
        uint256 billId = split.createBill(
            address(attacker),
            parts,
            shares,
            "Reentrancy Test",
            bytes32(0)
        );
        attacker.setBillId(billId);

        vm.prank(bob);
        split.payShare{value: 1 ether}(billId, bytes32(0));

        require(!attacker.attackSucceeded(), "reentrancy attack must fail");
    }

    function testFuzz_CreateAndPayCustomSplit(uint96 shareA, uint96 shareB) public {
        vm.assume(shareA > 0 && shareB > 0);
        uint256 a = uint256(shareA);
        uint256 b = uint256(shareB);

        vm.deal(alice, a);
        vm.deal(bob, b);

        address[] memory parts = new address[](2);
        parts[0] = alice;
        parts[1] = bob;
        uint256[] memory shares = new uint256[](2);
        shares[0] = a;
        shares[1] = b;

        vm.prank(creator);
        uint256 billId = split.createBill(
            recipient,
            parts,
            shares,
            "Fuzz Split",
            bytes32(0)
        );

        uint256 beforeBal = recipient.balance;
        vm.prank(alice);
        split.payShare{value: a}(billId, bytes32(0));
        require(split.remainingBalance(billId) == b, "fuzz remaining mismatch");

        vm.prank(bob);
        split.payShare{value: b}(billId, bytes32(0));

        QmsGroupSplit.Bill memory bill = split.getBill(billId);
        require(bill.settled, "fuzz bill must settle");
        require(bill.collectedAmount == a + b, "fuzz collected mismatch");
        require(recipient.balance == beforeBal + a + b, "fuzz payout mismatch");
    }
}
