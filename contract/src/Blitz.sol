// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract Blitz is Ownable, ReentrancyGuard {
    using ECDSA for bytes32;
    using MessageHashUtils for bytes32;

    /* ------------------------------------------------------------ */
    /* STORAGE
    /* ------------------------------------------------------------ */

    mapping(bytes => bool) public usedSignatures;
    mapping(address => uint256) public userNonce;

    address public serverSigner;
    bool public paused;

    /* ------------------------------------------------------------ */
    /* EVENTS
    /* ------------------------------------------------------------ */

    event EthDeposited(address indexed user, uint256 amount);
    event EthWithdrawn(address indexed user, uint256 amount);
    event ServerSignerUpdated(
        address indexed oldSigner,
        address indexed newSigner
    );
    event ContractPaused(bool paused);

    /* ------------------------------------------------------------ */
    /* ERRORS
    /* ------------------------------------------------------------ */

    error InvalidSignerAddress();
    error SignatureAlreadyUsed();
    error InvalidSignature();
    error InvalidNonce();
    error TransferFailed();
    error InsufficientBalance();
    error ContractIsPaused();

    /* ------------------------------------------------------------ */
    /* MODIFIERS
    /* ------------------------------------------------------------ */

    modifier whenNotPaused() {
        if (paused) revert ContractIsPaused();
        _;
    }

    constructor(address _serverSigner) Ownable(msg.sender) {
        if (_serverSigner == address(0)) revert InvalidSignerAddress();
        serverSigner = _serverSigner;
    }

    /* ------------------------------------------------------------ */
    /* DEPOSIT
    /* ------------------------------------------------------------ */

    receive() external payable {
        emit EthDeposited(msg.sender, msg.value);
    }

    function depositETH() external payable {
        emit EthDeposited(msg.sender, msg.value);
    }

    /* ------------------------------------------------------------ */
    /* WITHDRAW (SIGNATURE BASED)
    /* ------------------------------------------------------------ */

    function claimWithdrawal(
        uint256 amount,
        uint256 nonce,
        bytes calldata signature
    ) external nonReentrant whenNotPaused {
        if (usedSignatures[signature]) revert SignatureAlreadyUsed();
        if (nonce != userNonce[msg.sender]) revert InvalidNonce();
        if (!verifySignature(amount, nonce, signature))
            revert InvalidSignature();
        if (address(this).balance < amount) revert InsufficientBalance();

        usedSignatures[signature] = true;
        userNonce[msg.sender]++;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        if (!success) revert TransferFailed();

        emit EthWithdrawn(msg.sender, amount);
    }

    /* ------------------------------------------------------------ */
    /* SIGNATURE VERIFY
       Server signs:
       keccak256(user, amount, nonce, contract, chainId)
    /* ------------------------------------------------------------ */

    function verifySignature(
        uint256 amount,
        uint256 nonce,
        bytes memory signature
    ) public view returns (bool) {
        bytes32 messageHash = keccak256(
            abi.encodePacked(
                msg.sender,
                amount,
                nonce,
                address(this),
                block.chainid
            )
        );

        bytes32 signedHash = messageHash.toEthSignedMessageHash();
        return signedHash.recover(signature) == serverSigner;
    }

    /* ------------------------------------------------------------ */
    /* READ
    /* ------------------------------------------------------------ */

    function getUserNonce(address user) external view returns (uint256) {
        return userNonce[user];
    }

    function getEthBalance() external view returns (uint256) {
        return address(this).balance;
    }

    /* ------------------------------------------------------------ */
    /* OWNER CONTROLS
    /* ------------------------------------------------------------ */

    function updateServerSigner(address _newSigner) external onlyOwner {
        if (_newSigner == address(0)) revert InvalidSignerAddress();
        address oldSigner = serverSigner;
        serverSigner = _newSigner;
        emit ServerSignerUpdated(oldSigner, _newSigner);
    }

    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
        emit ContractPaused(_paused);
    }

    function ownerWithdrawETH(uint256 amount) external onlyOwner {
        if (address(this).balance < amount) revert InsufficientBalance();

        (bool success, ) = payable(owner()).call{value: amount}("");
        if (!success) revert TransferFailed();
    }
}
