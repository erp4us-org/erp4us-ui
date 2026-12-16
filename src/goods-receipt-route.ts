import { orderPurchasingGrants as grants } from './order-purchasing-api';

/** The goods receipts of purchase orders, in the warehouse area. */
export const goodsReceiptRoute = '/goods-receipts';
/** Reading a goods receipt needs the purchase order and Inventory's receipts. */
export const goodsReceiptGrants = [grants.read, grants.reservation] as const;
