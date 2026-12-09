import { WITHDRAWAL_REQUESTS_COLLECTION, CHANGE_REQUESTS_COLLECTION } from '../constants/index.js'
import { config } from '../config/config.js'

const withdrawalRequestEnabled = config.get('withdrawalRequestEnabled')
const COLLECTION_TO_USE = withdrawalRequestEnabled
  ? CHANGE_REQUESTS_COLLECTION
  : WITHDRAWAL_REQUESTS_COLLECTION

export const createWithdrawalRequestIndexes = async (db) => {
  const collection = db.collection(WITHDRAWAL_REQUESTS_COLLECTION)
  await collection.createIndex({ claimReference: 1 })
  await collection.createIndex({ agreementReference: 1 })
  await collection.createIndex({ sbi: 1 })
}

export const createChangeRequestsIndexes = async (db) => {
  const collection = db.collection(CHANGE_REQUESTS_COLLECTION)
  await collection.createIndex({ claimReference: 1 })
  await collection.createIndex({ agreementReference: 1 })
  await collection.createIndex({ sbi: 1 })
  await collection.createIndex({ status: 1 })
  await collection.createIndex({ typeOfChange: 1 })
}

export const createWithdrawalRequest = async ({ db, withdrawalRequest }) => {
  return db.collection(COLLECTION_TO_USE).insertOne(withdrawalRequest)
}

export const getWithdrawalRequestByClaimReference = async ({ db, claimReference }) => {
  return db.collection(COLLECTION_TO_USE).findOne({ claimReference }, { sort: { createdAt: -1 } })
}
