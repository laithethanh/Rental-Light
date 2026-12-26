import { seedAuth } from './faker/auth';
import { seedBilling } from './faker/billing';
import { seedFinance } from './faker/finance';
import { seedListingData } from './faker/listing';
import { seedProperty } from './faker/property';
import { seedSupport } from './faker/support';
import { seedTenancy } from './faker/tenancy';

export interface SeedFakerSummary {
  users: number;
  houses: number;
  rooms: number;
  services: number;
  contracts: number;
  deposits: number;
  bills: number;
  payments: number;
  maintenanceRequests: number;
  conversations: number;
  reviews: number;
  reports: number;
  notifications: number;
  activityLogs: number;
  listings: number;
  listingOrders: number;
  subscriptions: number;
  subscriptionInvoices: number;
  subscriptionPayments: number;
}

export const seedFakerData = async (): Promise<SeedFakerSummary> => {
  const auth = await seedAuth();
  const property = await seedProperty(auth);
  const tenancy = await seedTenancy(auth, property);
  const billing = await seedBilling(auth, property, tenancy);
  await seedFinance(auth, billing.payments);
  const support = await seedSupport(auth, property, tenancy, billing.bills);
  const listing = await seedListingData(auth, property);

  return {
    users: auth.users.length,
    houses: property.houses.length,
    rooms: property.rooms.length,
    services: property.services.length,
    contracts: tenancy.contracts.length,
    deposits: tenancy.deposits.length,
    bills: billing.bills.length,
    payments: billing.payments.filter((payment) => payment.id > 0).length,
    maintenanceRequests: support.maintenanceRequests,
    conversations: support.conversations,
    reviews: support.reviews,
    reports: support.reports + 24,
    notifications: support.notifications,
    activityLogs: support.activityLogs,
    listings: listing.listings,
    listingOrders: listing.listingOrders,
    subscriptions: listing.subscriptions,
    subscriptionInvoices: listing.subscriptionInvoices,
    subscriptionPayments: listing.subscriptionPayments,
  };
};
