import { ValidationError } from 'joi'
import { processClaim, isURNNumberUnique, getClaim, withdrawClaim } from './claims-service.js'
import {
  getApplication,
  getApplicationsBySbi,
  createFlag
} from '../../../repositories/application-repository.js'
import { isOWURNUnique } from '../../../repositories/ow-application-repository.js'
import { createWithdrawalRequest } from '../../../repositories/withdrawal-request-repository.js'
import {
  isURNUnique as isNWURNUnique,
  getClaimByReference,
  updateClaimStatus,
  setWithdrawalRequested
} from '../../../repositories/claim-repository.js'
import * as createReference from '../../../lib/create-reference.js'
import {
  saveClaimAndRelatedData,
  generateEventsAndComms
} from '../../../processing/claim/ahwr/processor.js'
import {
  generatePoultryEventsAndComms,
  savePoultryClaimAndRelatedData
} from '../../../processing/claim/poultry/processor.js'
import { trackError } from '../../../logging/logger.js'
import { raiseClaimWithdrawnEvent } from '../../../event-publisher/index.js'
import { config } from '../../../config/config.js'

jest.mock('../../../repositories/application-repository.js')
jest.mock('../../../repositories/claim-repository.js')
jest.mock('../../../repositories/ow-application-repository.js')
jest.mock('../../../repositories/withdrawal-request-repository.js')
jest.mock('../../../processing/claim/ahwr/processor.js')
jest.mock('../../../processing/claim/poultry/processor.js')
jest.mock('../../../logging/logger.js')
jest.mock('../../../event-publisher/index.js')
jest.mock('@hapi/boom', () => ({
  notFound: jest.fn((msg) => new Error(`NotFound: ${msg}`)),
  badRequest: jest.fn((msg) => new Error(`BadRequest: ${JSON.stringify(msg)}`)),
  conflict: jest.fn((msg) => new Error(`Conflict: ${msg}`))
}))

describe('processClaim', () => {
  describe('poultry claim', () => {
    const mockLogger = { setBindings: jest.fn(), error: jest.fn() }
    const mockDb = {}
    const payload = {
      applicationReference: 'POUL-AAAA-AAAA',
      type: 'REVIEW',
      reference: 'TEMP-CLAIM-O9UD-0025',
      createdBy: '2025-12-30T12:00:00Z',
      data: {
        typesOfPoultry: ['broilers', 'ducks'],
        dateOfVisit: new Date('2025-12-30T12:00:00Z'),
        minimumNumberOfBirds: 'yes',
        vetsName: 'vet name',
        vetRCVSNumber: '2323232',
        isOnlyHerdOnSbi: 'no',
        biosecurity: 'yes',
        biosecurityUsefulness: 'very-useful',
        changesInBiosecurity: 'bird-handling',
        costOfChanges: 'over-4500',
        biosecurityImprovements: 'no',
        site: {
          id: 'db32152a-724a-4c5d-8073-0901c8d307f7',
          version: 2,
          name: 'Poultry Unit',
          cph: '22/222/2222',
          same: 'no'
        }
      }
    }

    beforeEach(() => {
      jest.spyOn(createReference, 'createPoultryClaimReference')
    })

    afterEach(() => {
      jest.clearAllMocks()
    })

    test('creates and returns claim when valid request', async () => {
      const herdData = {
        id: 'db32152a-724a-4c5d-8073-0901c8d307f7',
        version: 1,
        cph: '12/345/6789',
        name: 'Broilers 2',
        associatedAt: '2025-10-21T09:28:49.760Z'
      }
      const saveClaimResult = {
        claim: {
          applicationReference: 'POUL-AAAA-AAAA',
          reference: 'PORE-O9UD-0025',
          data: {
            typesOfPoultry: ['broilers', 'ducks'],
            dateOfVisit: new Date('2025-12-30T12:00:00Z'),
            minimumNumberOfBirds: 'yes',
            vetsName: 'vet name',
            vetRCVSNumber: '2323232',
            biosecurity: 'yes',
            biosecurityUsefulness: 'very-useful',
            changesInBiosecurity: 'bird-handling',
            costOfChanges: 'over-4500',
            biosecurityImprovements: 'no',
            claimType: 'REVIEW'
          },
          type: 'REVIEW',
          createdBy: 'admin',
          status: 'ON_HOLD',
          herd: {
            id: 'db32152a-724a-4c5d-8073-0901c8d307f7',
            version: 1,
            cph: '12/345/6789',
            name: 'Sheep herd 2',
            associatedAt: '2025-10-21T09:28:49.760Z'
          }
        },
        siteCreated: true,
        herdData
      }
      const application = {
        flags: [],
        organisation: { sbi: '123456789' }
      }
      getApplication.mockResolvedValue(application)
      savePoultryClaimAndRelatedData.mockResolvedValue(saveClaimResult)

      const result = await processClaim({
        payload,
        logger: mockLogger,
        db: mockDb
      })

      expect(result).toEqual(saveClaimResult.claim)
      expect(createReference.createPoultryClaimReference).toHaveBeenCalledWith(
        'TEMP-CLAIM-O9UD-0025'
      )
      expect(savePoultryClaimAndRelatedData).toHaveBeenCalledWith({
        db: mockDb,
        sbi: '123456789',
        claimPayload: payload,
        claimReference: 'PORE-O9UD-0025',
        flags: [],
        logger: mockLogger
      })
      expect(generatePoultryEventsAndComms).toHaveBeenCalledWith(
        saveClaimResult.claim,
        application,
        herdData,
        'db32152a-724a-4c5d-8073-0901c8d307f7',
        true
      )
    })

    test('creates and returns claim when biosecurityImprovements is omitted from the payload', async () => {
      const { biosecurityImprovements, ...dataWithoutInterview } = payload.data
      const payloadWithoutInterview = { ...payload, data: dataWithoutInterview }

      const application = {
        flags: [],
        organisation: { sbi: '123456789' }
      }
      getApplication.mockResolvedValue(application)
      savePoultryClaimAndRelatedData.mockResolvedValue({
        claim: { reference: 'PORE-O9UD-0025' },
        siteCreated: true,
        herdData: {}
      })

      const result = await processClaim({
        payload: payloadWithoutInterview,
        logger: mockLogger,
        db: mockDb
      })

      expect(result).toEqual({ reference: 'PORE-O9UD-0025' })
      expect(savePoultryClaimAndRelatedData).toHaveBeenCalledWith(
        expect.objectContaining({ claimPayload: payloadWithoutInterview })
      )
    })

    test('passes agreement flags to savePoultryClaimAndRelatedData', async () => {
      const flags = [{}]
      const application = {
        flags,
        organisation: { sbi: '123456789' }
      }
      getApplication.mockResolvedValue(application)
      savePoultryClaimAndRelatedData.mockResolvedValue({
        claim: { reference: 'PORE-O9UD-0025' },
        siteCreated: true,
        herdData: {}
      })

      await processClaim({ payload, logger: mockLogger, db: mockDb })

      expect(savePoultryClaimAndRelatedData).toHaveBeenCalledWith(
        expect.objectContaining({ flags })
      )
    })
  })

  describe('standard herd claim', () => {
    const mockLogger = { setBindings: jest.fn(), error: jest.fn() }
    const mockDb = {}
    const payload = {
      applicationReference: 'IAHW-AAAA-AAAA',
      type: 'REVIEW',
      reference: 'TEMP-CLAIM-O9UD-0025',
      createdBy: '2025-12-30T12:00:00Z',
      data: {
        typeOfLivestock: 'beef',
        dateOfVisit: new Date('2025-12-30T12:00:00Z'),
        dateOfTesting: new Date('2025-12-30T12:00:00Z'),
        vetsName: 'vet name',
        vetRCVSNumber: '2323232',
        speciesNumbers: 'yes',
        laboratoryURN: 'AK-2024-38',
        testResults: 'negative',
        numberAnimalsTested: 5,
        herd: {
          id: 'db32152a-724a-4c5d-8073-0901c8d307f7',
          version: 2,
          name: 'Beef Herd',
          cph: '22/222/2222',
          reasons: [],
          same: 'no'
        }
      }
    }

    const wrongPayload = {
      applicationReference: 'IAHW-AAAA-AAAA',
      type: 'REVIEW',
      reference: 'TEMP-CLAIM-O9UD-0025',
      createdBy: '2025-12-30T12:00:00Z',
      data: {
        typeOfLivestock: 'beef',
        dateOfTesting: new Date('2025-12-30T12:00:00Z'),
        vetsName: 'vet name',
        vetRCVSNumber: '2323232',
        speciesNumbers: 'yes',
        laboratoryURN: 'AK-2024-38',
        testResults: 'negative',
        numberAnimalsTested: 5,
        herd: {
          id: 'db32152a-724a-4c5d-8073-0901c8d307f7',
          version: 2,
          name: 'Beef Herd',
          cph: '22/222/2222',
          reasons: [],
          same: 'no'
        }
      }
    }

    beforeEach(() => {
      jest.spyOn(createReference, 'createClaimReference')
    })

    afterEach(() => {
      jest.clearAllMocks()
    })

    const mockIsURNNumberUnique = (unique) => {
      getApplicationsBySbi.mockResolvedValue([{ reference: 'IAHW-7NF8-3KB9' }])
      isNWURNUnique.mockResolvedValue(unique)
      isOWURNUnique.mockResolvedValue(true)
    }

    test('creates and returns claim when valid request', async () => {
      const herdData = {
        id: 'db32152a-724a-4c5d-8073-0901c8d307f7',
        version: 1,
        cph: '12/345/6789',
        name: 'Sheep herd 2',
        reasons: ['uniqueHealthNeeds'],
        associatedAt: '2025-10-21T09:28:49.760Z'
      }
      const saveClaimResult = {
        claim: {
          applicationReference: 'IAHW-AAAA-AAAA',
          reference: 'REBC-O9UD-0025',
          data: {
            typeOfLivestock: 'sheep',
            dateOfVisit: '2025-10-20T00:00:00.000Z',
            dateOfTesting: '2024-01-22T00:00:00.000Z',
            vetsName: 'Jane Doe',
            vetRCVSNumber: 'AK-2024',
            laboratoryURN: 'AK-2024-38',
            numberAnimalsTested: 30,
            speciesNumbers: 'yes',
            amount: 4,
            claimType: 'REVIEW'
          },
          type: 'REVIEW',
          createdBy: 'admin',
          status: 'ON_HOLD',
          herd: {
            id: 'db32152a-724a-4c5d-8073-0901c8d307f7',
            version: 1,
            cph: '12/345/6789',
            name: 'Sheep herd 2',
            reasons: ['uniqueHealthNeeds'],
            associatedAt: '2025-10-21T09:28:49.760Z'
          }
        },
        isMultiHerdsClaim: true,
        herdGotUpdated: true,
        herdData
      }
      const application = {
        flags: [],
        organisation: { sbi: '123456789' }
      }
      getApplication.mockResolvedValue(application)
      mockIsURNNumberUnique(true)
      saveClaimAndRelatedData.mockResolvedValue(saveClaimResult)

      const result = await processClaim({
        payload,
        logger: mockLogger,
        db: mockDb
      })

      expect(result).toEqual(saveClaimResult.claim)
      expect(createReference.createClaimReference).toHaveBeenCalledWith(
        'TEMP-CLAIM-O9UD-0025',
        'REVIEW',
        'beef'
      )
      expect(saveClaimAndRelatedData).toHaveBeenCalledWith({
        db: mockDb,
        sbi: '123456789',
        claimPayload: payload,
        claimReference: 'REBC-O9UD-0025',
        flags: [],
        logger: mockLogger
      })
      expect(generateEventsAndComms).toHaveBeenCalledWith(
        true,
        saveClaimResult.claim,
        application,
        herdData,
        true,
        'db32152a-724a-4c5d-8073-0901c8d307f7'
      )
    })

    test('passes agreement flags to saveClaimAndRelatedData', async () => {
      const flags = [{}]
      const application = {
        flags,
        organisation: { sbi: '123456789' }
      }
      getApplication.mockResolvedValue(application)
      mockIsURNNumberUnique(true)
      saveClaimAndRelatedData.mockResolvedValue({
        claim: { reference: 'REBC-O9UD-0025' },
        isMultiHerdsClaim: false,
        herdData: {}
      })

      await processClaim({ payload, logger: mockLogger, db: mockDb })

      expect(saveClaimAndRelatedData).toHaveBeenCalledWith(expect.objectContaining({ flags }))
    })

    test('throws NotFound error when application does not exist', async () => {
      getApplication.mockResolvedValue(null)

      await expect(processClaim({ payload, logger: mockLogger, db: mockDb })).rejects.toThrow(
        'NotFound'
      )

      expect(getApplication).toHaveBeenCalledWith({
        db: mockDb,
        reference: 'IAHW-AAAA-AAAA'
      })
    })

    test('throws BadRequest when request is invalid', async () => {
      getApplication.mockResolvedValue({
        flags: [],
        organisation: { sbi: '123456789' }
      })

      await expect(
        processClaim({ payload: wrongPayload, logger: mockLogger, db: mockDb })
      ).rejects.toThrow('BadRequest')

      const validationError = new ValidationError(
        '"data.dateOfVisit" is required',
        ['data.dateOfVisit'],
        ''
      )
      expect(trackError).toHaveBeenCalledWith(
        mockLogger,
        validationError,
        'failed-validation',
        'Create claim validation error'
      )
    })

    test('throws BadRequest when URN number is not unique', async () => {
      getApplication.mockResolvedValue({
        flags: [],
        organisation: { sbi: '123456789' }
      })
      mockIsURNNumberUnique(false)

      await expect(processClaim({ payload, logger: mockLogger, db: mockDb })).rejects.toThrow(
        'BadRequest'
      )

      expect(isNWURNUnique).toHaveBeenCalledWith({
        db: mockDb,
        laboratoryURN: 'AK-2024-38',
        applicationReferences: ['IAHW-7NF8-3KB9'],
        includeWithdrawns: false
      })
      expect(isOWURNUnique).toHaveBeenCalledWith({
        db: mockDb,
        sbi: '123456789',
        laboratoryURN: 'AK-2024-38'
      })
    })

    test('throws error when claim was not created', async () => {
      getApplication.mockResolvedValue({
        flags: [],
        organisation: { sbi: '123456789' }
      })
      mockIsURNNumberUnique(true)
      saveClaimAndRelatedData.mockResolvedValue({ claim: null })

      await expect(processClaim({ payload, logger: mockLogger, db: mockDb })).rejects.toThrow(
        'Claim was not created'
      )
    })
  })
})

describe('isURNNumberUnique', () => {
  const db = {}
  const sbi = '123456789'
  const laboratoryURN = '3552981'

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('returns true when URN does not exist in NW and OW claims', async () => {
    getApplicationsBySbi.mockResolvedValue([
      { reference: 'IAHW-7NF8-3KB9' },
      { reference: 'IAHW-G7B4-UTZ5' }
    ])
    isNWURNUnique.mockResolvedValue(true)
    isOWURNUnique.mockResolvedValue(true)

    const result = await isURNNumberUnique({ db, sbi, laboratoryURN })

    expect(getApplicationsBySbi).toHaveBeenCalledWith(db, sbi)
    expect(isNWURNUnique).toHaveBeenCalledWith({
      db,
      applicationReferences: ['IAHW-7NF8-3KB9', 'IAHW-G7B4-UTZ5'],
      laboratoryURN,
      includeWithdrawns: false
    })
    expect(isOWURNUnique).toHaveBeenCalledWith({
      db,
      sbi,
      laboratoryURN
    })
    expect(result).toEqual({ isURNUnique: true })
  })

  it('returns false when URN exists in either NW and OW claims ', async () => {
    getApplicationsBySbi.mockResolvedValue([
      { reference: 'IAHW-7NF8-3KB9' },
      { reference: 'IAHW-G7B4-UTZ5' }
    ])
    isNWURNUnique.mockResolvedValue(false)
    isOWURNUnique.mockResolvedValue(true)

    const result = await isURNNumberUnique({ db, sbi, laboratoryURN })

    expect(result).toEqual({ isURNUnique: false })
  })

  it('passes includeWithdrawns through to the NW uniqueness check', async () => {
    getApplicationsBySbi.mockResolvedValue([{ reference: 'IAHW-7NF8-3KB9' }])
    isNWURNUnique.mockResolvedValue(true)
    isOWURNUnique.mockResolvedValue(true)

    await isURNNumberUnique({ db, sbi, laboratoryURN, includeWithdrawns: true })

    expect(isNWURNUnique).toHaveBeenCalledWith({
      db,
      applicationReferences: ['IAHW-7NF8-3KB9'],
      laboratoryURN,
      includeWithdrawns: true
    })
  })
})

describe('getClaim', () => {
  const db = {}

  beforeEach(() => {
    jest.clearAllMocks()
    config.set('withdrawalRequestEnabled', true)
  })

  afterEach(() => {
    config.set('withdrawalRequestEnabled', false)
  })

  describe('when withdrawalRequestEnabled is off', () => {
    it('does not return isWithdrawalRequested, even when the claim has it set', async () => {
      config.set('withdrawalRequestEnabled', false)
      getClaimByReference.mockResolvedValue({
        reference: 'REF',
        applicationReference: 'APP',
        status: 'IN_CHECK',
        isWithdrawalRequested: true
      })

      const result = await getClaim({ db, reference: 'REF' })

      expect(result).not.toHaveProperty('isWithdrawalRequested')
    })
  })

  it('returns claim when claim exists for reference', async () => {
    getClaimByReference.mockResolvedValue({
      reference: 'FUBC-JTTU-SDQ7',
      applicationReference: 'IAHW-G3CL-V59P',
      createdAt: new Date('2025-08-15T09:00:53.000Z'),
      updatedAt: new Date('2025-08-15T09:00:53.000Z'),
      createdBy: 'admin',
      updatedBy: null,
      type: 'FOLLOW_UP',
      data: {
        amount: 837,
        piHunt: 'yes',
        vetsName: 'frrrr',
        claimType: 'E',
        biosecurity: 'yes',
        dateOfVisit: new Date('2025-08-15T00:00:00.000Z'),
        testResults: 'negative',
        dateOfTesting: new Date('2025-08-15T00:00:00.000Z'),
        laboratoryURN: 'URN34567ddd',
        vetRCVSNumber: '1234567',
        speciesNumbers: 'yes',
        typeOfLivestock: 'beef',
        piHuntAllAnimals: 'yes',
        piHuntRecommended: 'yes',
        reviewTestResults: 'negative'
      },
      status: 'IN_CHECK',
      statusHistory: [],
      herd: {
        id: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
        cph: '12/345/6789',
        name: 'EventTester',
        reasons: ['uniqueHealthNeeds'],
        version: 2,
        associatedAt: new Date('2025-08-15T09:00:53.420Z')
      },
      updateHistory: []
    })

    const result = await getClaim({ db, reference: 'FUBC-JTTU-SDQ7' })

    expect(getClaimByReference).toHaveBeenCalledWith(db, 'FUBC-JTTU-SDQ7')
    expect(result).toEqual({
      reference: 'FUBC-JTTU-SDQ7',
      applicationReference: 'IAHW-G3CL-V59P',
      createdAt: new Date('2025-08-15T09:00:53.000Z'),
      type: 'FOLLOW_UP',
      data: {
        amount: 837,
        piHunt: 'yes',
        vetsName: 'frrrr',
        claimType: 'E',
        biosecurity: 'yes',
        dateOfVisit: new Date('2025-08-15T00:00:00.000Z'),
        testResults: 'negative',
        dateOfTesting: new Date('2025-08-15T00:00:00.000Z'),
        laboratoryURN: 'URN34567ddd',
        vetRCVSNumber: '1234567',
        speciesNumbers: 'yes',
        typeOfLivestock: 'beef',
        piHuntAllAnimals: 'yes',
        piHuntRecommended: 'yes',
        reviewTestResults: 'negative'
      },
      status: 'IN_CHECK',
      statusHistory: [],
      herd: {
        id: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
        cph: '12/345/6789',
        name: 'EventTester',
        reasons: ['uniqueHealthNeeds'],
        version: 2,
        associatedAt: new Date('2025-08-15T09:00:53.420Z')
      },
      updateHistory: [],
      isWithdrawalRequested: false
    })
  })

  describe('isWithdrawalRequested', () => {
    const claimDoc = { reference: 'REF', applicationReference: 'APP', status: 'IN_CHECK' }

    it('is true when the claim has the flag set, without any extra lookup', async () => {
      getClaimByReference.mockResolvedValue({ ...claimDoc, isWithdrawalRequested: true })

      const result = await getClaim({ db, reference: 'REF' })

      expect(result.isWithdrawalRequested).toBe(true)
    })

    it('is false when the claim has no flag (claims created before the field existed)', async () => {
      getClaimByReference.mockResolvedValue(claimDoc)

      const result = await getClaim({ db, reference: 'REF' })

      expect(result.isWithdrawalRequested).toBe(false)
    })

    it('is false when the flag has been cleared', async () => {
      getClaimByReference.mockResolvedValue({ ...claimDoc, isWithdrawalRequested: false })

      const result = await getClaim({ db, reference: 'REF' })

      expect(result.isWithdrawalRequested).toBe(false)
    })
  })

  it('returns not found error when claim does not exist for reference ', async () => {
    getClaimByReference.mockResolvedValue(null)

    await expect(getClaim({ db, reference: 'FUBC-JTTU-SDQ7' })).rejects.toThrow('Claim not found')
  })
})

describe('withdrawClaim', () => {
  const db = {}
  const reference = 'REBC-VA4R-TRL7'
  const withdrawal = {
    reasonForWithdrawal: 'unintentionalTypingError',
    issueDiscovery: 'customerContactedRPA',
    withdrawalDetails: 'The date of visit was a typo'
  }
  const claim = { reference, status: 'IN_CHECK', applicationReference: 'IAHW-1234-APP1' }

  beforeEach(() => {
    jest.clearAllMocks()
    setWithdrawalRequested.mockResolvedValue(true)
    config.set('withdrawalRequestEnabled', true)
  })

  afterEach(() => {
    config.set('withdrawalRequestEnabled', false)
  })

  it('throws not found when the claim does not exist', async () => {
    getClaimByReference.mockResolvedValue(null)

    await expect(withdrawClaim({ db, reference, withdrawal, user: 'admin' })).rejects.toThrow(
      'Claim not found'
    )
    expect(setWithdrawalRequested).not.toHaveBeenCalled()
    expect(createWithdrawalRequest).not.toHaveBeenCalled()
  })

  it('throws and changes nothing when the claim is not in check', async () => {
    getClaimByReference.mockResolvedValue({ reference, status: 'READY_TO_PAY' })

    await expect(withdrawClaim({ db, reference, withdrawal, user: 'admin' })).rejects.toThrow(
      'Claim must be in check to request a withdrawal'
    )
    expect(getApplication).not.toHaveBeenCalled()
    expect(setWithdrawalRequested).not.toHaveBeenCalled()
    expect(createWithdrawalRequest).not.toHaveBeenCalled()
  })

  describe('when the claim is in check', () => {
    beforeEach(() => {
      getClaimByReference.mockResolvedValue(claim)
      getApplication.mockResolvedValue({
        reference: 'IAHW-1234-APP1',
        organisation: { sbi: '123456789' },
        flags: []
      })
    })

    it('sets the flag on the claim, then stores a Pending request', async () => {
      await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

      expect(setWithdrawalRequested).toHaveBeenCalledWith({
        db,
        reference,
        isWithdrawalRequested: true
      })
      expect(createWithdrawalRequest).toHaveBeenCalledWith({
        db,
        withdrawalRequest: {
          claimReference: reference,
          agreementReference: 'IAHW-1234-APP1',
          sbi: '123456789',
          reasonForChange: 'unintentionalTypingError',
          issueDiscovery: 'customerContactedRPA',
          changeDetails: 'The date of visit was a typo',
          createdBy: 'admin',
          createdAt: expect.any(Date),
          status: 'PENDING',
          typeOfChange: 'CLAIM_WITHDRAWN'
        }
      })
    })

    it('returns the claim still in check, with the flag set', async () => {
      const result = await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

      expect(result).toEqual({ ...claim, isWithdrawalRequested: true })
    })

    it('stores the withdrawal details with the pending request', async () => {
      await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

      expect(createWithdrawalRequest.mock.calls[0][0].withdrawalRequest.withdrawalDetails).toBe(
        'The date of visit was a typo'
      )
    })

    it('does not change the claim status, flag the agreement or raise a withdrawn event', async () => {
      await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

      expect(updateClaimStatus).not.toHaveBeenCalled()
      expect(createFlag).not.toHaveBeenCalled()
      expect(raiseClaimWithdrawnEvent).not.toHaveBeenCalled()
    })

    it('throws a conflict and stores nothing when a request is already pending', async () => {
      setWithdrawalRequested.mockResolvedValue(false)

      await expect(withdrawClaim({ db, reference, withdrawal, user: 'admin' })).rejects.toThrow(
        'A withdrawal request is already pending for this claim'
      )
      expect(createWithdrawalRequest).not.toHaveBeenCalled()
    })

    it('clears the flag again when storing the request fails', async () => {
      createWithdrawalRequest.mockRejectedValue(new Error('db down'))

      await expect(withdrawClaim({ db, reference, withdrawal, user: 'admin' })).rejects.toThrow(
        'db down'
      )
      expect(setWithdrawalRequested).toHaveBeenLastCalledWith({
        db,
        reference,
        isWithdrawalRequested: false
      })
    })
  })
})

describe('withdrawClaim when withdrawalRequestEnabled is off (pre AHWR-2298 behaviour)', () => {
  const db = {}
  const reference = 'REBC-VA4R-TRL7'
  const withdrawal = {
    reasonForWithdrawal: 'unintentionalTypingError',
    issueDiscovery: 'customerContactedRPA',
    withdrawalDetails: 'The date of visit was a typo'
  }
  const updatedClaim = {
    reference,
    applicationReference: 'IAHW-1234-APP1',
    status: 'WITHDRAWN',
    updatedBy: 'admin',
    updatedAt: new Date('2026-01-01T09:00:00.000Z')
  }

  beforeEach(() => {
    jest.clearAllMocks()
    config.set('withdrawalRequestEnabled', false)
    createWithdrawalRequest.mockReset() // an earlier test leaves it rejecting
    getClaimByReference.mockResolvedValue({
      reference,
      status: 'IN_CHECK',
      applicationReference: 'IAHW-1234-APP1'
    })
    getApplication.mockResolvedValue({
      reference: 'IAHW-1234-APP1',
      organisation: { sbi: '123456789' },
      flags: []
    })
    updateClaimStatus.mockResolvedValue(updatedClaim)
  })

  it('defaults to off', () => {
    expect(config.default('withdrawalRequestEnabled')).toBe(false)
  })

  it('throws not found when the claim does not exist', async () => {
    getClaimByReference.mockResolvedValue(null)

    await expect(withdrawClaim({ db, reference, withdrawal, user: 'admin' })).rejects.toThrow(
      'Claim not found'
    )
    expect(updateClaimStatus).not.toHaveBeenCalled()
  })

  it('throws and changes nothing when the claim is not in check', async () => {
    getClaimByReference.mockResolvedValue({ reference, status: 'READY_TO_PAY' })

    await expect(withdrawClaim({ db, reference, withdrawal, user: 'admin' })).rejects.toThrow(
      'Claim must be in check to be withdrawn'
    )
    expect(createWithdrawalRequest).not.toHaveBeenCalled()
    expect(updateClaimStatus).not.toHaveBeenCalled()
    expect(setWithdrawalRequested).not.toHaveBeenCalled()
  })

  it('stores the request, withdraws the claim immediately and raises the withdrawn event', async () => {
    const result = await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

    expect(setWithdrawalRequested).not.toHaveBeenCalled()
    expect(createWithdrawalRequest).toHaveBeenCalledWith({
      db,
      withdrawalRequest: expect.objectContaining({ claimReference: reference, createdBy: 'admin' })
    })
    expect(updateClaimStatus).toHaveBeenCalledWith(
      expect.objectContaining({ reference, status: 'WITHDRAWN', user: 'admin' })
    )
    expect(raiseClaimWithdrawnEvent).toHaveBeenCalledTimes(1)
    expect(result).toBe(updatedClaim)
  })

  it('raises the withdrawn event with the exact withdrawal details entered', async () => {
    await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

    expect(raiseClaimWithdrawnEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        sbi: '123456789',
        data: {
          reference,
          applicationReference: 'IAHW-1234-APP1',
          status: 'WITHDRAWN',
          withdrawalReason: 'unintentionalTypingError',
          withdrawalDiscoveryMethod: 'customerContactedRPA',
          withdrawalDetails: 'The date of visit was a typo'
        }
      })
    )
  })

  it('keeps long, multi-line withdrawal details unchanged in the withdrawn event', async () => {
    const withdrawalDetails = `${'a'.repeat(5000)}, "quoted"\nsecond line <b>&</b>`

    await withdrawClaim({
      db,
      reference,
      withdrawal: { ...withdrawal, withdrawalDetails },
      user: 'admin'
    })

    expect(raiseClaimWithdrawnEvent.mock.calls[0][0].data.withdrawalDetails).toBe(withdrawalDetails)
    expect(createWithdrawalRequest.mock.calls[0][0].withdrawalRequest.withdrawalDetails).toBe(
      withdrawalDetails
    )
  })

  it.each([undefined, false])(
    'does not touch the pending marker when isWithdrawalRequested is %s',
    async (isWithdrawalRequested) => {
      getClaimByReference.mockResolvedValue({
        reference,
        status: 'IN_CHECK',
        applicationReference: 'IAHW-1234-APP1',
        isWithdrawalRequested
      })

      await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

      expect(setWithdrawalRequested).not.toHaveBeenCalled()
    }
  )

  describe('when a withdrawal request is pending', () => {
    beforeEach(() => {
      getClaimByReference.mockResolvedValue({
        reference,
        status: 'IN_CHECK',
        applicationReference: 'IAHW-1234-APP1',
        isWithdrawalRequested: true
      })
    })

    it('clears the pending marker after the status update', async () => {
      await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

      expect(setWithdrawalRequested).toHaveBeenCalledTimes(1)
      expect(setWithdrawalRequested).toHaveBeenCalledWith({
        db,
        reference,
        isWithdrawalRequested: false
      })
      expect(updateClaimStatus.mock.invocationCallOrder[0]).toBeLessThan(
        setWithdrawalRequested.mock.invocationCallOrder[0]
      )
    })

    it('keeps the pending marker when the status update fails', async () => {
      updateClaimStatus.mockRejectedValueOnce(new Error('db down'))

      await expect(withdrawClaim({ db, reference, withdrawal, user: 'admin' })).rejects.toThrow(
        'db down'
      )
      expect(setWithdrawalRequested).not.toHaveBeenCalled()
    })
  })

  it('flags the agreement when it is not flagged yet', async () => {
    await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

    expect(createFlag).toHaveBeenCalledTimes(1)
  })

  it('does not flag the agreement again when it is already flagged', async () => {
    getApplication.mockResolvedValue({
      reference: 'IAHW-1234-APP1',
      organisation: { sbi: '123456789' },
      flags: [{ appliesToMh: true }]
    })

    await withdrawClaim({ db, reference, withdrawal, user: 'admin' })

    expect(createFlag).not.toHaveBeenCalled()
  })
})
