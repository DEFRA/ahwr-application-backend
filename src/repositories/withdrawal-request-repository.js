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
  const pipeline = [
    { $match: { claimReference } },
    {
      $lookup: {
        from: COLLECTION_TO_USE,
        let: { claimRef: '$claimReference', agreementRef: '$agreementReference' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$reference', '$$claimRef'] },
                  { $eq: ['$applicationReference', '$$agreementRef'] }
                ]
              }
            }
          }
        ],
        as: 'claim'
      }
    },
    { $unwind: { path: '$claim', preserveNullAndEmptyArrays: true } },
    { $sort: { createdAt: -1 } },
    { $limit: 1 }
  ]
  const [result] = await db.collection(COLLECTION_TO_USE).aggregate(pipeline).toArray()

  return result ?? null
}

export const updateWithdrawalRequest = async ({ reference, status, updatedBy, db }) => {
  await db.collection(COLLECTION_TO_USE).findOneAndUpdate(
    { claimReference: reference },
    {
      $set: {
        status,
        updatedBy,
        updatedAt: new Date()
      }
    },
    { sort: { createdAt: -1 } }
  )
}
