import {
  DeviceToken,
  LandlordProfile,
  Permission,
  RefreshToken,
  Role,
  RolePermission,
  SecurityEvent,
  Session,
  User,
  UserIdentity,
} from './auth.models';
import { AppSetting, BankAccount, UserRole } from './account.models';
import {
  Amenity,
  House,
  HouseImage,
  Room,
  RoomAmenity,
  RoomAsset,
  RoomImage,
  RoomService,
  Service,
  ServicePriceHistory,
} from './property.models';
import {
  Contract,
  ContractOccupant,
  ContractRentChange,
  Deposit,
  DepositRefundTransfer,
  HandoverItem,
  HandoverRecord,
  MoveOutRequest,
  RentalRequest,
} from './lease.models';
import {
  Bill,
  BillDetail,
  ContractSettlement,
  ElectricWaterUsage,
  Payment,
  PaymentAllocation,
} from './billing.models';
import {
  ActivityLog,
  Conversation,
  MaintenanceComment,
  MaintenanceImage,
  MaintenanceRequest,
  Message,
  Notification,
  Report,
  Review,
} from './support.models';
import { MediaAsset } from './media.models';
import {
  LandlordPayout,
  PaymentRefund,
  PayoutItem,
  PayoutRecoveryItem,
  PayoutRefundRecovery,
} from './finance.models';
import {
  LandlordSubscription,
  Listing,
  ListingAmenity,
  ListingBoostPrice,
  ListingFavorite,
  ListingImage,
  ListingOrder,
  ListingPackage,
  SubscriptionInvoice,
  SubscriptionInvoiceItem,
  SubscriptionPayment,
} from './listing.models';

export * from './auth.models';
export * from './account.models';
export * from './property.models';
export * from './lease.models';
export * from './billing.models';
export * from './support.models';
export * from './media.models';
export * from './finance.models';
export * from './listing.models';
export { sequelize } from '../config/database';

User.belongsTo(MediaAsset, { foreignKey: 'avatarMediaId', as: 'avatarMedia' });
MediaAsset.hasMany(User, { foreignKey: 'avatarMediaId', as: 'avatarUsers' });
User.hasMany(MediaAsset, { foreignKey: 'uploadedBy', as: 'uploadedMedia' });
MediaAsset.belongsTo(User, { foreignKey: 'uploadedBy', as: 'uploader' });

UserIdentity.belongsTo(MediaAsset, { foreignKey: 'idCardFrontMediaId', as: 'idCardFrontMedia' });
UserIdentity.belongsTo(MediaAsset, { foreignKey: 'idCardBackMediaId', as: 'idCardBackMedia' });

AppSetting.belongsTo(MediaAsset, { foreignKey: 'logoMediaId', as: 'logoMedia' });
BankAccount.belongsTo(MediaAsset, { foreignKey: 'qrCodeMediaId', as: 'qrCodeMedia' });

User.hasOne(UserIdentity, { foreignKey: 'userId', as: 'identity' });
UserIdentity.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasOne(LandlordProfile, { foreignKey: 'userId', as: 'landlordProfile' });
LandlordProfile.belongsTo(User, { foreignKey: 'userId', as: 'user' });
LandlordProfile.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });
User.hasMany(LandlordProfile, { foreignKey: 'reviewedBy', as: 'reviewedLandlordProfiles' });

User.hasMany(Session, { foreignKey: 'userId', as: 'sessions' });
Session.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(RefreshToken, { foreignKey: 'userId', as: 'refreshTokens' });
Session.hasMany(RefreshToken, { foreignKey: 'sessionId', as: 'refreshTokens' });
RefreshToken.belongsTo(User, { foreignKey: 'userId', as: 'user' });
RefreshToken.belongsTo(Session, { foreignKey: 'sessionId', as: 'session' });
RefreshToken.belongsTo(RefreshToken, { foreignKey: 'parentTokenId', as: 'parentToken' });
RefreshToken.belongsTo(RefreshToken, {
  foreignKey: 'replacedByTokenId',
  as: 'replacedByToken',
});
RefreshToken.hasMany(RefreshToken, { foreignKey: 'parentTokenId', as: 'childTokens' });
RefreshToken.hasOne(RefreshToken, { foreignKey: 'replacedByTokenId', as: 'previousToken' });

User.hasMany(SecurityEvent, { foreignKey: 'userId', as: 'securityEvents' });
SecurityEvent.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Session.hasMany(SecurityEvent, { foreignKey: 'sessionId', as: 'securityEvents' });
SecurityEvent.belongsTo(Session, { foreignKey: 'sessionId', as: 'session' });

User.hasMany(DeviceToken, { foreignKey: 'userId', as: 'deviceTokens' });
DeviceToken.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.belongsToMany(Role, {
  through: UserRole,
  foreignKey: 'userId',
  otherKey: 'roleId',
  as: 'roles',
});
Role.belongsToMany(User, {
  through: UserRole,
  foreignKey: 'roleId',
  otherKey: 'userId',
  as: 'users',
});
Role.belongsToMany(Permission, {
  through: RolePermission,
  foreignKey: 'roleId',
  otherKey: 'permissionId',
  as: 'permissions',
});
Permission.belongsToMany(Role, {
  through: RolePermission,
  foreignKey: 'permissionId',
  otherKey: 'roleId',
  as: 'roles',
});

User.hasMany(UserRole, { foreignKey: 'userId', as: 'roleAssignments' });
UserRole.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Role.hasMany(UserRole, { foreignKey: 'roleId', as: 'userRoles' });
UserRole.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
User.hasMany(UserRole, { foreignKey: 'grantedBy', as: 'grantedRoles' });
UserRole.belongsTo(User, { foreignKey: 'grantedBy', as: 'grantedByUser' });

Role.hasMany(RolePermission, { foreignKey: 'roleId', as: 'rolePermissions' });
RolePermission.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
Permission.hasMany(RolePermission, { foreignKey: 'permissionId', as: 'rolePermissions' });
RolePermission.belongsTo(Permission, { foreignKey: 'permissionId', as: 'permission' });

User.hasMany(BankAccount, { foreignKey: 'userId', as: 'bankAccounts' });
BankAccount.belongsTo(User, { foreignKey: 'userId', as: 'owner' });
House.belongsTo(BankAccount, { foreignKey: 'defaultBankAccountId', as: 'defaultBankAccount' });
BankAccount.hasMany(House, { foreignKey: 'defaultBankAccountId', as: 'defaultHouses' });

User.hasMany(House, { foreignKey: 'landlordId', as: 'houses' });
House.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });
User.hasMany(House, { foreignKey: 'reviewedBy', as: 'reviewedHouses' });
House.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });

House.hasMany(HouseImage, { foreignKey: 'houseId', as: 'images' });
HouseImage.belongsTo(House, { foreignKey: 'houseId', as: 'house' });
HouseImage.belongsTo(MediaAsset, { foreignKey: 'mediaId', as: 'media' });

House.hasMany(Room, { foreignKey: 'houseId', as: 'rooms' });
Room.belongsTo(House, { foreignKey: 'houseId', as: 'house' });

Room.hasMany(RoomImage, { foreignKey: 'roomId', as: 'images' });
RoomImage.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
RoomImage.belongsTo(MediaAsset, { foreignKey: 'mediaId', as: 'media' });

Room.belongsToMany(Amenity, {
  through: RoomAmenity,
  foreignKey: 'roomId',
  otherKey: 'amenityId',
  as: 'amenities',
});
Amenity.belongsToMany(Room, {
  through: RoomAmenity,
  foreignKey: 'amenityId',
  otherKey: 'roomId',
  as: 'rooms',
});
Room.hasMany(RoomAmenity, { foreignKey: 'roomId', as: 'roomAmenities' });
RoomAmenity.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
Amenity.hasMany(RoomAmenity, { foreignKey: 'amenityId', as: 'roomAmenities' });
RoomAmenity.belongsTo(Amenity, { foreignKey: 'amenityId', as: 'amenity' });

Room.hasMany(RoomAsset, { foreignKey: 'roomId', as: 'assets' });
RoomAsset.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });

House.hasMany(Service, { foreignKey: 'houseId', as: 'services' });
Service.belongsTo(House, { foreignKey: 'houseId', as: 'house' });

Service.hasMany(ServicePriceHistory, { foreignKey: 'serviceId', as: 'priceHistory' });
ServicePriceHistory.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
User.hasMany(ServicePriceHistory, { foreignKey: 'changedBy', as: 'servicePriceChanges' });
ServicePriceHistory.belongsTo(User, { foreignKey: 'changedBy', as: 'changedByUser' });

Room.belongsToMany(Service, {
  through: RoomService,
  foreignKey: 'roomId',
  otherKey: 'serviceId',
  as: 'services',
});
Service.belongsToMany(Room, {
  through: RoomService,
  foreignKey: 'serviceId',
  otherKey: 'roomId',
  as: 'rooms',
});
Room.hasMany(RoomService, { foreignKey: 'roomId', as: 'roomServices' });
RoomService.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
Service.hasMany(RoomService, { foreignKey: 'serviceId', as: 'roomServices' });
RoomService.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
House.hasMany(RoomService, { foreignKey: 'houseId', as: 'roomServices' });
RoomService.belongsTo(House, { foreignKey: 'houseId', as: 'house' });

User.hasMany(RentalRequest, { foreignKey: 'userId', as: 'rentalRequests' });
RentalRequest.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Room.hasMany(RentalRequest, { foreignKey: 'roomId', as: 'rentalRequests' });
RentalRequest.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
User.hasMany(RentalRequest, { foreignKey: 'handledBy', as: 'handledRentalRequests' });
RentalRequest.belongsTo(User, { foreignKey: 'handledBy', as: 'handler' });

Room.hasMany(Contract, { foreignKey: 'roomId', as: 'contracts' });
Contract.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
User.hasMany(Contract, { foreignKey: 'landlordId', as: 'landlordContracts' });
Contract.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });
User.hasMany(Contract, { foreignKey: 'tenantId', as: 'tenantContracts' });
Contract.belongsTo(User, { foreignKey: 'tenantId', as: 'tenant' });
User.hasMany(Contract, { foreignKey: 'createdBy', as: 'createdContracts' });
Contract.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
Contract.hasMany(Contract, {
  foreignKey: 'renewedFromContractId',
  as: 'renewals',
});Contract.belongsTo(Contract, {
  foreignKey: 'renewedFromContractId',
  as: 'renewedFromContract',
});
Contract.belongsTo(MediaAsset, { foreignKey: 'contractPdfMediaId', as: 'contractPdfMedia' });

Contract.hasMany(ContractOccupant, { foreignKey: 'contractId', as: 'occupants' });
ContractOccupant.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });
ContractOccupant.belongsTo(MediaAsset, { foreignKey: 'idCardFrontMediaId', as: 'idCardFrontMedia' });
ContractOccupant.belongsTo(MediaAsset, { foreignKey: 'idCardBackMediaId', as: 'idCardBackMedia' });
User.hasMany(ContractOccupant, { foreignKey: 'userId', as: 'occupancies' });
ContractOccupant.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Contract.hasMany(ContractRentChange, { foreignKey: 'contractId', as: 'rentChanges' });
ContractRentChange.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });
User.hasMany(ContractRentChange, { foreignKey: 'createdBy', as: 'contractRentChanges' });
ContractRentChange.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

Contract.hasMany(HandoverRecord, { foreignKey: 'contractId', as: 'handovers' });
HandoverRecord.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });
User.hasMany(HandoverRecord, { foreignKey: 'recordedBy', as: 'recordedHandovers' });
HandoverRecord.belongsTo(User, { foreignKey: 'recordedBy', as: 'recorder' });

HandoverRecord.hasMany(HandoverItem, { foreignKey: 'handoverId', as: 'items' });
HandoverItem.belongsTo(HandoverRecord, { foreignKey: 'handoverId', as: 'handover' });
HandoverItem.belongsTo(MediaAsset, { foreignKey: 'photoMediaId', as: 'photoMedia' });
RoomAsset.hasMany(HandoverItem, { foreignKey: 'roomAssetId', as: 'handoverItems' });
HandoverItem.belongsTo(RoomAsset, { foreignKey: 'roomAssetId', as: 'roomAsset' });

Contract.hasMany(MoveOutRequest, { foreignKey: 'contractId', as: 'moveOutRequests' });
MoveOutRequest.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });
User.hasMany(MoveOutRequest, { foreignKey: 'requestedBy', as: 'moveOutRequests' });
MoveOutRequest.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });
User.hasMany(MoveOutRequest, { foreignKey: 'handledBy', as: 'handledMoveOutRequests' });
MoveOutRequest.belongsTo(User, { foreignKey: 'handledBy', as: 'handler' });

User.hasMany(Deposit, { foreignKey: 'userId', as: 'deposits' });
Deposit.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Room.hasMany(Deposit, { foreignKey: 'roomId', as: 'deposits' });
Deposit.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
RentalRequest.hasMany(Deposit, { foreignKey: 'rentalRequestId', as: 'deposits' });
Deposit.belongsTo(RentalRequest, { foreignKey: 'rentalRequestId', as: 'rentalRequest' });
Contract.hasMany(Deposit, { foreignKey: 'contractId', as: 'deposits' });
Deposit.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });
User.hasMany(Deposit, { foreignKey: 'refundedBy', as: 'refundedDeposits' });
Deposit.belongsTo(User, { foreignKey: 'refundedBy', as: 'refundedByUser' });

Deposit.hasMany(DepositRefundTransfer, { foreignKey: 'depositId', as: 'refundTransfers' });
DepositRefundTransfer.belongsTo(Deposit, { foreignKey: 'depositId', as: 'deposit' });
User.hasMany(DepositRefundTransfer, {
  foreignKey: 'confirmedBy',
  as: 'confirmedDepositRefunds',
});
DepositRefundTransfer.belongsTo(User, { foreignKey: 'confirmedBy', as: 'confirmer' });

Contract.hasMany(Bill, { foreignKey: 'contractId', as: 'bills' });
Bill.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });
User.hasMany(Bill, { foreignKey: 'landlordId', as: 'bills' });
Bill.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });

Bill.hasMany(BillDetail, { foreignKey: 'billId', as: 'details' });
BillDetail.belongsTo(Bill, { foreignKey: 'billId', as: 'bill' });
Service.hasMany(BillDetail, { foreignKey: 'serviceId', as: 'billDetails' });
BillDetail.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });

Room.hasMany(ElectricWaterUsage, { foreignKey: 'roomId', as: 'meterReadings' });
ElectricWaterUsage.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
Service.hasMany(ElectricWaterUsage, { foreignKey: 'serviceId', as: 'meterReadings' });
ElectricWaterUsage.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
Bill.hasMany(ElectricWaterUsage, { foreignKey: 'billId', as: 'meterReadings' });
ElectricWaterUsage.belongsTo(Bill, { foreignKey: 'billId', as: 'bill' });
User.hasMany(ElectricWaterUsage, { foreignKey: 'recordedBy', as: 'recordedMeterReadings' });
ElectricWaterUsage.belongsTo(User, { foreignKey: 'recordedBy', as: 'recorder' });
ElectricWaterUsage.belongsTo(MediaAsset, { foreignKey: 'imageProofMediaId', as: 'imageProofMedia' });

Bill.hasMany(Payment, { foreignKey: 'billId', as: 'payments' });
Payment.belongsTo(Bill, { foreignKey: 'billId', as: 'bill' });
Deposit.hasMany(Payment, { foreignKey: 'depositId', as: 'payments' });
Payment.belongsTo(Deposit, { foreignKey: 'depositId', as: 'deposit' });
User.hasMany(Payment, { foreignKey: 'payerId', as: 'paymentsMade' });
Payment.belongsTo(User, { foreignKey: 'payerId', as: 'payer' });
User.hasMany(Payment, { foreignKey: 'landlordId', as: 'paymentsReceived' });
Payment.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });
BankAccount.hasMany(Payment, { foreignKey: 'receiverBankAccountId', as: 'receivedPayments' });
Payment.belongsTo(BankAccount, { foreignKey: 'receiverBankAccountId', as: 'receiverBankAccount' });
User.hasMany(Payment, { foreignKey: 'confirmedBy', as: 'confirmedPayments' });
Payment.belongsTo(User, { foreignKey: 'confirmedBy', as: 'confirmer' });
Payment.belongsTo(MediaAsset, { foreignKey: 'proofImageMediaId', as: 'proofImageMedia' });

Payment.hasMany(PaymentAllocation, { foreignKey: 'paymentId', as: 'allocations' });
PaymentAllocation.belongsTo(Payment, { foreignKey: 'paymentId', as: 'payment' });
Bill.hasMany(PaymentAllocation, { foreignKey: 'billId', as: 'allocations' });
PaymentAllocation.belongsTo(Bill, { foreignKey: 'billId', as: 'bill' });


Contract.hasOne(ContractSettlement, { foreignKey: 'contractId', as: 'settlement' });
ContractSettlement.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });
Bill.hasOne(ContractSettlement, { foreignKey: 'finalBillId', as: 'settlement' });
ContractSettlement.belongsTo(Bill, { foreignKey: 'finalBillId', as: 'finalBill' });
User.hasMany(ContractSettlement, { foreignKey: 'settledBy', as: 'settlements' });
ContractSettlement.belongsTo(User, { foreignKey: 'settledBy', as: 'settler' });

Room.hasMany(MaintenanceRequest, { foreignKey: 'roomId', as: 'maintenanceRequests' });
MaintenanceRequest.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
Contract.hasMany(MaintenanceRequest, { foreignKey: 'contractId', as: 'maintenanceRequests' });
MaintenanceRequest.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });
User.hasMany(MaintenanceRequest, { foreignKey: 'tenantId', as: 'maintenanceRequests' });
MaintenanceRequest.belongsTo(User, { foreignKey: 'tenantId', as: 'tenant' });
User.hasMany(MaintenanceRequest, {
  foreignKey: 'assignedTo',
  as: 'assignedMaintenanceRequests',
});
MaintenanceRequest.belongsTo(User, { foreignKey: 'assignedTo', as: 'assignee' });
MaintenanceRequest.belongsTo(Bill, { foreignKey: 'chargeBillId', as: 'chargeBill' });

MaintenanceRequest.hasMany(MaintenanceImage, { foreignKey: 'requestId', as: 'images' });
MaintenanceImage.belongsTo(MaintenanceRequest, { foreignKey: 'requestId', as: 'request' });
MaintenanceImage.belongsTo(MediaAsset, { foreignKey: 'mediaId', as: 'media' });
MaintenanceRequest.hasMany(MaintenanceComment, { foreignKey: 'requestId', as: 'comments' });
MaintenanceComment.belongsTo(MaintenanceRequest, { foreignKey: 'requestId', as: 'request' });
User.hasMany(MaintenanceComment, { foreignKey: 'userId', as: 'maintenanceComments' });
MaintenanceComment.belongsTo(User, { foreignKey: 'userId', as: 'user' });

House.hasMany(Review, { foreignKey: 'houseId', as: 'reviews' });
Review.belongsTo(House, { foreignKey: 'houseId', as: 'house' });
User.hasMany(Review, { foreignKey: 'userId', as: 'reviews' });
Review.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Contract.hasOne(Review, { foreignKey: 'contractId', as: 'review' });
Review.belongsTo(Contract, { foreignKey: 'contractId', as: 'contract' });

User.hasMany(Report, { foreignKey: 'reporterId', as: 'reports' });
Report.belongsTo(User, { foreignKey: 'reporterId', as: 'reporter' });
User.hasMany(Report, { foreignKey: 'handledBy', as: 'handledReports' });
Report.belongsTo(User, { foreignKey: 'handledBy', as: 'handler' });

House.hasMany(Conversation, { foreignKey: 'houseId', as: 'conversations' });
Conversation.belongsTo(House, { foreignKey: 'houseId', as: 'house' });
Room.hasMany(Conversation, { foreignKey: 'roomId', as: 'conversations' });
Conversation.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
User.hasMany(Conversation, { foreignKey: 'tenantId', as: 'tenantConversations' });
Conversation.belongsTo(User, { foreignKey: 'tenantId', as: 'tenant' });
User.hasMany(Conversation, { foreignKey: 'landlordId', as: 'landlordConversations' });
Conversation.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });

Conversation.hasMany(Message, { foreignKey: 'conversationId', as: 'messages' });
Message.belongsTo(Conversation, { foreignKey: 'conversationId', as: 'conversation' });
User.hasMany(Message, { foreignKey: 'senderId', as: 'messages' });
Message.belongsTo(User, { foreignKey: 'senderId', as: 'sender' });
Message.belongsTo(MediaAsset, { foreignKey: 'attachmentMediaId', as: 'attachmentMedia' });

User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(ActivityLog, { foreignKey: 'userId', as: 'activityLogs' });
ActivityLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(Listing, { foreignKey: 'userId', as: 'listings' });
Listing.belongsTo(User, { foreignKey: 'userId', as: 'poster' });
User.hasMany(Listing, { foreignKey: 'reviewedBy', as: 'reviewedListings' });
Listing.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });
House.hasMany(Listing, { foreignKey: 'houseId', as: 'listings' });
Listing.belongsTo(House, { foreignKey: 'houseId', as: 'house' });
Room.hasMany(Listing, { foreignKey: 'roomId', as: 'listings' });
Listing.belongsTo(Room, { foreignKey: 'roomId', as: 'room' });
ListingPackage.hasMany(Listing, { foreignKey: 'packageId', as: 'listings' });
Listing.belongsTo(ListingPackage, { foreignKey: 'packageId', as: 'package' });

Listing.hasMany(ListingImage, { foreignKey: 'listingId', as: 'images' });
ListingImage.belongsTo(Listing, { foreignKey: 'listingId', as: 'listing' });
ListingImage.belongsTo(MediaAsset, { foreignKey: 'mediaId', as: 'media' });

Listing.belongsToMany(Amenity, {
  through: ListingAmenity,
  foreignKey: 'listingId',
  otherKey: 'amenityId',
  as: 'amenities',
});
Amenity.belongsToMany(Listing, {
  through: ListingAmenity,
  foreignKey: 'amenityId',
  otherKey: 'listingId',
  as: 'listings',
});
Listing.hasMany(ListingAmenity, { foreignKey: 'listingId', as: 'listingAmenities' });
ListingAmenity.belongsTo(Listing, { foreignKey: 'listingId', as: 'listing' });
Amenity.hasMany(ListingAmenity, { foreignKey: 'amenityId', as: 'listingAmenities' });
ListingAmenity.belongsTo(Amenity, { foreignKey: 'amenityId', as: 'amenity' });

User.belongsToMany(Listing, {
  through: ListingFavorite,
  foreignKey: 'userId',
  otherKey: 'listingId',
  as: 'favoriteListings',
});
Listing.belongsToMany(User, {
  through: ListingFavorite,
  foreignKey: 'listingId',
  otherKey: 'userId',
  as: 'favoritedByUsers',
});
User.hasMany(ListingFavorite, { foreignKey: 'userId', as: 'listingFavorites' });
ListingFavorite.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Listing.hasMany(ListingFavorite, { foreignKey: 'listingId', as: 'favorites' });
ListingFavorite.belongsTo(Listing, { foreignKey: 'listingId', as: 'listing' });

Listing.hasMany(ListingOrder, { foreignKey: 'listingId', as: 'orders' });
ListingOrder.belongsTo(Listing, { foreignKey: 'listingId', as: 'listing' });
User.hasMany(ListingOrder, { foreignKey: 'userId', as: 'listingOrders' });
ListingOrder.belongsTo(User, { foreignKey: 'userId', as: 'buyer' });
ListingPackage.hasMany(ListingOrder, { foreignKey: 'packageId', as: 'orders' });
ListingOrder.belongsTo(ListingPackage, { foreignKey: 'packageId', as: 'package' });

ListingPackage.hasOne(ListingBoostPrice, { foreignKey: 'packageId', as: 'boostPrice' });
ListingBoostPrice.belongsTo(ListingPackage, { foreignKey: 'packageId', as: 'package' });

House.hasOne(LandlordSubscription, { foreignKey: 'houseId', as: 'subscription' });
LandlordSubscription.belongsTo(House, { foreignKey: 'houseId', as: 'house' });
User.hasMany(LandlordSubscription, { foreignKey: 'landlordId', as: 'subscriptions' });
LandlordSubscription.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });
LandlordSubscription.hasMany(SubscriptionInvoice, {
  foreignKey: 'subscriptionId',
  as: 'invoices',
});
SubscriptionInvoice.belongsTo(LandlordSubscription, {
  foreignKey: 'subscriptionId',
  as: 'subscription',
});

SubscriptionInvoice.hasMany(SubscriptionInvoiceItem, {
  foreignKey: 'invoiceId',
  as: 'items',
});
SubscriptionInvoiceItem.belongsTo(SubscriptionInvoice, {
  foreignKey: 'invoiceId',
  as: 'invoice',
});
SubscriptionInvoiceItem.belongsTo(House, { foreignKey: 'houseId', as: 'house' });

SubscriptionInvoice.hasMany(SubscriptionPayment, {
  foreignKey: 'invoiceId',
  as: 'payments',
});
SubscriptionPayment.belongsTo(SubscriptionInvoice, {
  foreignKey: 'invoiceId',
  as: 'invoice',
});
LandlordSubscription.hasMany(SubscriptionPayment, {
  foreignKey: 'subscriptionId',
  as: 'payments',
});
SubscriptionPayment.belongsTo(LandlordSubscription, {
  foreignKey: 'subscriptionId',
  as: 'subscription',
});
User.hasMany(SubscriptionPayment, {
  foreignKey: 'landlordId',
  as: 'subscriptionPayments',
});
SubscriptionPayment.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });

Payment.hasMany(PaymentRefund, { foreignKey: 'paymentId', as: 'refunds' });
PaymentRefund.belongsTo(Payment, { foreignKey: 'paymentId', as: 'payment' });
User.hasMany(PaymentRefund, { foreignKey: 'requestedBy', as: 'requestedPaymentRefunds' });
PaymentRefund.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });
User.hasMany(PaymentRefund, { foreignKey: 'processedBy', as: 'processedPaymentRefunds' });
PaymentRefund.belongsTo(User, { foreignKey: 'processedBy', as: 'processor' });

User.hasMany(LandlordPayout, { foreignKey: 'landlordId', as: 'payouts' });
LandlordPayout.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });
BankAccount.hasMany(LandlordPayout, {
  foreignKey: 'receiverBankAccountId',
  as: 'payouts',
});
LandlordPayout.belongsTo(BankAccount, {
  foreignKey: 'receiverBankAccountId',
  as: 'receiverBankAccount',
});
User.hasMany(LandlordPayout, { foreignKey: 'requestedBy', as: 'requestedPayouts' });
LandlordPayout.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });
User.hasMany(LandlordPayout, { foreignKey: 'processedBy', as: 'processedPayouts' });
LandlordPayout.belongsTo(User, { foreignKey: 'processedBy', as: 'processor' });

LandlordPayout.hasMany(PayoutItem, { foreignKey: 'payoutId', as: 'items' });
PayoutItem.belongsTo(LandlordPayout, { foreignKey: 'payoutId', as: 'payout' });
Payment.hasMany(PayoutItem, { foreignKey: 'paymentId', as: 'payoutItems' });
PayoutItem.belongsTo(Payment, { foreignKey: 'paymentId', as: 'payment' });

PayoutItem.hasOne(PayoutRefundRecovery, { foreignKey: 'payoutItemId', as: 'recovery' });
PayoutRefundRecovery.belongsTo(PayoutItem, { foreignKey: 'payoutItemId', as: 'payoutItem' });
Payment.hasMany(PayoutRefundRecovery, { foreignKey: 'paymentId', as: 'payoutRecoveries' });
PayoutRefundRecovery.belongsTo(Payment, { foreignKey: 'paymentId', as: 'payment' });
PaymentRefund.hasOne(PayoutRefundRecovery, { foreignKey: 'refundId', as: 'recovery' });
PayoutRefundRecovery.belongsTo(PaymentRefund, { foreignKey: 'refundId', as: 'refund' });
User.hasMany(PayoutRefundRecovery, { foreignKey: 'landlordId', as: 'payoutRecoveries' });
PayoutRefundRecovery.belongsTo(User, { foreignKey: 'landlordId', as: 'landlord' });
User.hasMany(PayoutRefundRecovery, { foreignKey: 'processedBy', as: 'processedRecoveries' });
PayoutRefundRecovery.belongsTo(User, { foreignKey: 'processedBy', as: 'processor' });

LandlordPayout.hasMany(PayoutRecoveryItem, { foreignKey: 'payoutId', as: 'recoveryItems' });
PayoutRecoveryItem.belongsTo(LandlordPayout, { foreignKey: 'payoutId', as: 'payout' });
PayoutRefundRecovery.hasMany(PayoutRecoveryItem, {
  foreignKey: 'recoveryId',
  as: 'payoutItems',
});
PayoutRecoveryItem.belongsTo(PayoutRefundRecovery, {
  foreignKey: 'recoveryId',
  as: 'recovery',
});
