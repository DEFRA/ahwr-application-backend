import {
  createWithdrawalRequestIndexes,
  createChangeRequestsIndexes,
  createWithdrawalRequest,
  getWithdrawalRequestByClaimReference,
  getWithdrawalRequestById,
  updateWithdrawalRequest
} from './withdrawal-request-repository.js'
import {
  WITHDRAWAL_REQUESTS_COLLECTION,
  CHANGE_REQUESTS_COLLECTION,
  CLAIMS_COLLECTION
} from '../constants/index.js'
import { config } from '../config/config.js'
import { ObjectId } from 'mongodb'

describe('withdrawal-request-repository', () => {
  describe('createWithdrawalRequestIndexes', () => {
    it('should create an index on each of the three references', async () => {
      const mockCreateIndex = jest.fn()
      const mockCollection = { createIndex: mockCreateIndex }
      const mockDb = { collection: jest.fn(() => mockCollection) }

      await createWithdrawalRequestIndexes(mockDb)

      expect(mockDb.collection).toHaveBeenCalledWith(WITHDRAWAL_REQUESTS_COLLECTION)
      expect(mockCreateIndex).toHaveBeenCalledWith({ claimReference: 1 })
      expect(mockCreateIndex).toHaveBeenCalledWith({ agreementReference: 1 })
      expect(mockCreateIndex).toHaveBeenCalledWith({ sbi: 1 })
    })
  })

  describe('createChangeRequestsIndexes', () => {
    it('should create an index on each of the three references', async () => {
      const mockCreateIndex = jest.fn()
      const mockCollection = { createIndex: mockCreateIndex }
      const mockDb = { collection: jest.fn(() => mockCollection) }

      await createChangeRequestsIndexes(mockDb)

      expect(mockDb.collection).toHaveBeenCalledWith(CHANGE_REQUESTS_COLLECTION)
      expect(mockCreateIndex).toHaveBeenCalledWith({ claimReference: 1 })
      expect(mockCreateIndex).toHaveBeenCalledWith({ agreementReference: 1 })
      expect(mockCreateIndex).toHaveBeenCalledWith({ sbi: 1 })
      expect(mockCreateIndex).toHaveBeenCalledWith({ status: 1 })
      expect(mockCreateIndex).toHaveBeenCalledWith({ typeOfChange: 1 })
    })
  })

  describe('createWithdrawalRequest', () => {
    it('should insert the withdrawal request into the collection', async () => {
      const mockInsertOne = jest.fn().mockResolvedValue({ insertedId: 'abc' })
      const mockFind = jest
        .fn()
        .mockReturnValue({ toArray: jest.fn().mockResolvedValue([{ type: 'beef' }]) })
      const mockClaimsCollection = { find: mockFind }
      const mockWithdrawalCollection = { insertOne: mockInsertOne }
      const mockDb = {
        collection: jest.fn((collectionName) => {
          if (collectionName === CLAIMS_COLLECTION) {
            return mockClaimsCollection
          }
          return mockWithdrawalCollection
        })
      }
      const withdrawalRequest = {
        claimReference: 'REBC-VA4R-TRL7',
        agreementReference: 'IAHW-1234-APP1',
        sbi: '123456789',
        reasonForWithdrawal: 'unintentionalTypingError',
        issueDiscovery: 'customerContactedRPA',
        withdrawalDetails: 'The date of visit was a typo'
      }

      const result = await createWithdrawalRequest({ db: mockDb, withdrawalRequest })

      expect(mockDb.collection).toHaveBeenCalledWith(CLAIMS_COLLECTION)
      expect(mockDb.collection).toHaveBeenCalledWith(WITHDRAWAL_REQUESTS_COLLECTION)
      expect(mockInsertOne).toHaveBeenCalledWith({
        claimType: 'beef',
        agreementType: 'IAHW',
        ...withdrawalRequest
      })
      expect(result).toEqual({ insertedId: 'abc' })
    })
  })

  describe('getWithdrawalRequestByClaimReference', () => {
    beforeEach(() => {
      config.set('withdrawalRequestEnabled', true)
    })

    const mockAggregate = (toArray) => ({
      aggregate: jest.fn(() => ({ toArray }))
    })

    it('should return the most recent withdrawal request joined to its claim', async () => {
      const withdrawalRequest = {
        claimReference: 'REBC-VA4R-TRL7',
        agreementReference: 'IAHW-1234-APP1',
        reasonForWithdrawal: 'unintentionalTypingError',
        issueDiscovery: 'customerContactedRPA',
        withdrawalDetails: 'The date of visit was a typo',
        claim: [{ reference: 'REBC-VA4R-TRL7' }]
      }
      const toArray = jest.fn().mockResolvedValue([withdrawalRequest])
      const mockCollection = mockAggregate(toArray)
      const mockDb = { collection: jest.fn(() => mockCollection) }

      const result = await getWithdrawalRequestByClaimReference({
        db: mockDb,
        claimReference: 'REBC-VA4R-TRL7'
      })

      expect(mockDb.collection).toHaveBeenCalledWith(WITHDRAWAL_REQUESTS_COLLECTION)
      expect(result).toEqual(withdrawalRequest)
    })

    it('should match the claim on both reference and applicationReference', async () => {
      // set the feature flag here
      const toArray = jest.fn().mockResolvedValue([])
      const mockCollection = mockAggregate(toArray)
      const mockDb = { collection: jest.fn(() => mockCollection) }

      await getWithdrawalRequestByClaimReference({
        db: mockDb,
        claimReference: 'REBC-VA4R-TRL7'
      })

      expect(mockCollection.aggregate).toHaveBeenCalledWith([
        { $match: { claimReference: 'REBC-VA4R-TRL7' } },
        {
          $lookup: {
            from: CLAIMS_COLLECTION,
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
      ])
    })

    it('should return null when no withdrawal request matches', async () => {
      const toArray = jest.fn().mockResolvedValue([])
      const mockCollection = mockAggregate(toArray)
      const mockDb = { collection: jest.fn(() => mockCollection) }

      const result = await getWithdrawalRequestByClaimReference({
        db: mockDb,
        claimReference: 'REBC-VA4R-TRL7'
      })

      expect(result).toBeNull()
    })
  })

  describe('getWithdrawalRequestById', () => {
    const requestId = '691df90a35d046309ef9fe45'
    const mockAggregate = (toArray) => ({
      aggregate: jest.fn(() => ({ toArray }))
    })

    it('should return the withdrawal request joined to its claim', async () => {
      const withdrawalRequest = {
        _id: new ObjectId(requestId),
        claimReference: 'REBC-VA4R-TRL7',
        claim: { reference: 'REBC-VA4R-TRL7' }
      }
      const toArray = jest.fn().mockResolvedValue([withdrawalRequest])
      const mockCollection = mockAggregate(toArray)
      const mockDb = { collection: jest.fn(() => mockCollection) }

      const result = await getWithdrawalRequestById({ db: mockDb, id: requestId })

      expect(mockDb.collection).toHaveBeenCalledWith(WITHDRAWAL_REQUESTS_COLLECTION)
      expect(mockCollection.aggregate).toHaveBeenCalledWith([
        { $match: { _id: new ObjectId(requestId) } },
        {
          $lookup: {
            from: CLAIMS_COLLECTION,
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
      ])
      expect(result).toEqual(withdrawalRequest)
    })

    it('should return null when no withdrawal request matches', async () => {
      const toArray = jest.fn().mockResolvedValue([])
      const mockCollection = mockAggregate(toArray)
      const mockDb = { collection: jest.fn(() => mockCollection) }

      const result = await getWithdrawalRequestById({ db: mockDb, id: requestId })

      expect(result).toBeNull()
    })

    it('should propagate errors from the database', async () => {
      const error = new Error('Database error')
      const toArray = jest.fn().mockRejectedValue(error)
      const mockCollection = mockAggregate(toArray)
      const mockDb = { collection: jest.fn(() => mockCollection) }

      await expect(getWithdrawalRequestById({ db: mockDb, id: requestId })).rejects.toThrow(error)
    })
  })

  describe('updateWithdrawalRequest', () => {
    beforeEach(() => {
      config.set('withdrawalRequestEnabled', true)
    })

    const requestId = '691df90a35d046309ef9fe45'

    it('should update the withdrawal request by id', async () => {
      const mockFindOneAndUpdate = jest.fn().mockResolvedValue({})
      const mockCollection = { findOneAndUpdate: mockFindOneAndUpdate }
      const mockDb = { collection: jest.fn(() => mockCollection) }

      await updateWithdrawalRequest({
        db: mockDb,
        id: requestId,
        status: 'APPROVED',
        updatedBy: 'test-user'
      })

      expect(mockDb.collection).toHaveBeenCalledWith(WITHDRAWAL_REQUESTS_COLLECTION)
      expect(mockFindOneAndUpdate).toHaveBeenCalledWith(
        { _id: new ObjectId(requestId) },
        {
          $set: {
            status: 'APPROVED',
            updatedBy: 'test-user',
            updatedAt: expect.any(Date)
          }
        },
        { sort: { createdAt: -1 } }
      )
    })

    it('should propagate errors from the database', async () => {
      const error = new Error('Database error')
      const mockFindOneAndUpdate = jest.fn().mockRejectedValue(error)
      const mockCollection = { findOneAndUpdate: mockFindOneAndUpdate }
      const mockDb = { collection: jest.fn(() => mockCollection) }

      await expect(
        updateWithdrawalRequest({
          db: mockDb,
          id: requestId,
          status: 'REJECTED',
          updatedBy: 'test-user'
        })
      ).rejects.toThrow(error)
    })
  })
})
