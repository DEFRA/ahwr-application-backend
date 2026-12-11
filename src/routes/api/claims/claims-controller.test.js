import { StatusCodes } from 'http-status-codes'
import Boom from '@hapi/boom'
import {
  createClaimHandler,
  isURNUniqueHandler,
  getClaimHandler,
  updateClaimStatusHandler,
  updateClaimDataHandler,
  getClaimsCountHandler,
  withdrawClaimHandler,
  getWithdrawalRequestHandler,
  processWithdrawalClaimHandler
} from './claims-controller.js'
import { processClaim, isURNNumberUnique, getClaim, withdrawClaim } from './claims-service.js'
import {
  getClaimByReference,
  getClaimsCount,
  updateClaimData,
  updateClaimStatus
} from '../../../repositories/claim-repository.js'
import { ObjectId } from 'mongodb'
import { findApplication, getApplication } from '../../../repositories/application-repository.js'
import { raiseClaimEvents, raiseClaimWithdrawnEvent } from '../../../event-publisher/index.js'
import { STATUS, POULTRY_SCHEME, AHWR_SCHEME } from 'ffc-ahwr-common-library'
import {
  publishRequestForPaymentEvent,
  publishStatusChangeEvent
} from '../../../messaging/publish-outbound-notification.js'
import { isVisitDateAfterPIHuntAndDairyGoLive } from '../../../lib/context-helper.js'
import { claimDataUpdateEvent } from '../../../event-publisher/claim-data-update-event.js'
import {
  getWithdrawalRequestByClaimReference,
  updateWithdrawalRequest
} from '../../../repositories/withdrawal-request-repository.js'
import { config } from '../../../config/config.js'

jest.mock('./claims-service.js')
jest.mock('../../../repositories/claim-repository.js')
jest.mock('../../../repositories/application-repository.js')
jest.mock('../../../event-publisher/index.js')
jest.mock('../../../messaging/publish-outbound-notification.js')
jest.mock('../../../event-publisher/claim-data-update-event.js')
jest.mock('../../../lib/context-helper.js')
jest.mock('../../../repositories/withdrawal-request-repository.js')

describe('createClaimHandler', () => {
  const mockRequest = {
    payload: {
      applicationReference: 'IAHW-AAAA-AAAA',
      reference: 'TEMP-CLAIM-O9UD-0025',
      data: {
        typeOfLivestock: 'sheep',
        dateOfVisit: '2025-10-20T00:00:00.000Z',
        dateOfTesting: '2024-01-22T00:00:00.000Z',
        vetsName: 'Afshin',
        vetRCVSNumber: 'AK-2024',
        laboratoryURN: 'AK-2024-38',
        numberAnimalsTested: 30,
        speciesNumbers: 'yes',
        herd: {
          id: '123456789',
          version: 1,
          name: 'Sheep herd 2',
          cph: 'someCph',
          reasons: ['reasonOne', 'reasonTwo'],
          same: 'yes'
        }
      },
      type: 'REVIEW',
      createdBy: 'admin'
    },
    logger: { error: jest.fn(), info: jest.fn() },
    db: {}
  }
  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis()
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should return 200 and the created claim when successful', async () => {
    const mockClaim = {
      applicationReference: 'IAHW-AAAA-AAAA',
      reference: 'RESH-O9UD-0025',
      data: {
        typeOfLivestock: 'sheep',
        dateOfVisit: '2025-10-20T00:00:00.000Z',
        dateOfTesting: '2024-01-22T00:00:00.000Z',
        vetsName: 'Afshin',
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
        cph: 'someCph',
        name: 'Sheep herd 2',
        reasons: ['reasonOne', 'reasonTwo'],
        associatedAt: '2025-10-21T09:28:49.760Z'
      }
    }

    processClaim.mockResolvedValue(mockClaim)

    const result = await createClaimHandler(mockRequest, mockHapi)

    expect(processClaim).toHaveBeenCalledWith({
      payload: mockRequest.payload,
      logger: mockRequest.logger,
      db: mockRequest.db
    })
    expect(mockHapi.response).toHaveBeenCalledWith(mockClaim)
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
    expect(result).toBe(mockHapi)
  })

  it('should rethrow Boom errors', async () => {
    const boomError = Boom.badRequest('Invalid input')
    processClaim.mockRejectedValue(boomError)

    await expect(createClaimHandler(mockRequest, mockHapi)).rejects.toThrow(boomError)
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: boomError },
      'Failed to create claim'
    )
  })

  it('should wrap non-Boom errors in Boom.internal', async () => {
    const genericError = new Error('Database failure')
    processClaim.mockRejectedValue(genericError)

    await expect(createClaimHandler(mockRequest, mockHapi)).rejects.toThrow(
      Boom.internal(genericError)
    )
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: genericError },
      'Failed to create claim'
    )
  })
})

describe('isURNUniqueHandler', () => {
  const mockRequest = {
    payload: {
      sbi: '123456789',
      laboratoryURN: 'URN34567ddd'
    },
    query: {
      includeWithdrawns: false
    },
    logger: { error: jest.fn(), info: jest.fn() },
    db: {}
  }
  const mockResult = {
    isURNUnique: true
  }
  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis()
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should return 200 and the result', async () => {
    isURNNumberUnique.mockResolvedValue(mockResult)

    const result = await isURNUniqueHandler(mockRequest, mockHapi)

    expect(isURNNumberUnique).toHaveBeenCalledWith({
      laboratoryURN: 'URN34567ddd',
      sbi: '123456789',
      db: mockRequest.db,
      includeWithdrawns: false
    })
    expect(mockHapi.response).toHaveBeenCalledWith(mockResult)
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
    expect(result).toBe(mockHapi)
  })

  it('should rethrow Boom errors', async () => {
    const boomError = Boom.badRequest('Invalid input')
    isURNNumberUnique.mockRejectedValue(boomError)

    await expect(isURNUniqueHandler(mockRequest, mockHapi)).rejects.toThrow(boomError)
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: boomError },
      'Failed to check if URN is unique'
    )
  })

  it('should wrap non-Boom errors in Boom.internal', async () => {
    const genericError = new Error('Database failure')
    isURNNumberUnique.mockRejectedValue(genericError)

    await expect(isURNUniqueHandler(mockRequest, mockHapi)).rejects.toThrow(
      Boom.internal(genericError)
    )
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: genericError },
      'Failed to check if URN is unique'
    )
  })
})

describe('getClaimsCountHandler', () => {
  const mockRequest = {
    query: {
      cph: '22/333/4444',
      herdId: '0e4f55ea-ed42-4139-9c46-c75ba63b0742'
    },
    logger: { error: jest.fn(), info: jest.fn() },
    db: {}
  }
  const mockResult = {
    count: 2
  }
  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis()
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should return count of claims', async () => {
    getClaimsCount.mockResolvedValue(2)

    const result = await getClaimsCountHandler(mockRequest, mockHapi)

    expect(getClaimsCount).toHaveBeenCalledWith({
      cph: '22/333/4444',
      herdId: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
      db: mockRequest.db
    })
    expect(mockHapi.response).toHaveBeenCalledWith(mockResult)
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
    expect(result).toBe(mockHapi)
  })

  it('should pass scheme through to getClaimsCount for the poultry scheme', async () => {
    const requestWithScheme = {
      ...mockRequest,
      query: {
        cph: '22/333/4444',
        herdId: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
        scheme: POULTRY_SCHEME
      }
    }
    getClaimsCount.mockResolvedValue(1)

    await getClaimsCountHandler(requestWithScheme, mockHapi)

    expect(getClaimsCount).toHaveBeenCalledWith({
      cph: '22/333/4444',
      herdId: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
      scheme: POULTRY_SCHEME,
      db: requestWithScheme.db
    })
  })

  it('should pass scheme through to getClaimsCount for the ahwr scheme', async () => {
    const requestWithScheme = {
      ...mockRequest,
      query: {
        cph: '22/333/4444',
        herdId: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
        scheme: AHWR_SCHEME
      }
    }
    getClaimsCount.mockResolvedValue(3)

    await getClaimsCountHandler(requestWithScheme, mockHapi)

    expect(getClaimsCount).toHaveBeenCalledWith({
      cph: '22/333/4444',
      herdId: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
      scheme: AHWR_SCHEME,
      db: requestWithScheme.db
    })
  })

  it('should pass includeWithdrawns through to getClaimsCount', async () => {
    const requestWithIncludeWithdrawns = {
      ...mockRequest,
      query: {
        cph: '22/333/4444',
        herdId: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
        includeWithdrawns: true
      }
    }
    getClaimsCount.mockResolvedValue(2)

    await getClaimsCountHandler(requestWithIncludeWithdrawns, mockHapi)

    expect(getClaimsCount).toHaveBeenCalledWith({
      cph: '22/333/4444',
      herdId: '0e4f55ea-ed42-4139-9c46-c75ba63b0742',
      includeWithdrawns: true,
      db: requestWithIncludeWithdrawns.db
    })
  })

  it('should rethrow Boom errors', async () => {
    const boomError = Boom.badRequest('Invalid input')
    getClaimsCount.mockRejectedValue(boomError)

    await expect(getClaimsCountHandler(mockRequest, mockHapi)).rejects.toThrow(boomError)
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: boomError },
      'Failed to retrieve claims count'
    )
  })

  it('should wrap non-Boom errors in Boom.internal', async () => {
    const genericError = new Error('Database failure')
    getClaimsCount.mockRejectedValue(genericError)

    await expect(getClaimsCountHandler(mockRequest, mockHapi)).rejects.toThrow(
      Boom.internal(genericError)
    )
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: genericError },
      'Failed to retrieve claims count'
    )
  })
})

describe('getClaimHandler', () => {
  const mockRequest = {
    logger: { error: jest.fn(), info: jest.fn() },
    db: {},
    params: {
      reference: 'REBC-VA4R-TRL7'
    }
  }
  const mockResult = {
    applicationReference: 'IAHW-G3CL-V59P',
    createdAt: '2025-04-24T08:24:24.092Z',
    data: {
      amount: 522,
      claimType: 'R',
      dateOfTesting: '2025-04-24T00:00:00.000Z',
      dateOfVisit: '2025-04-25T00:00:00.000Z',
      laboratoryURN: 'w5436346ret',
      numberAnimalsTested: '10',
      speciesNumbers: 'yes',
      testResults: 'negative',
      typeOfLivestock: 'beef',
      vetRCVSNumber: '1111111',
      vetsName: 'Mr C test'
    },
    herd: {},
    reference: 'REBC-VA4R-TRL7',
    status: 'IN_CHECK',
    statusHistory: [],
    type: 'REVIEW',
    updateHistory: [
      {
        createdAt: '2025-04-25T13:05:39.937Z',
        createdBy: 'Carroll, Aaron',
        eventType: 'claim-vetsName',
        id: 'e3d320b7-b2cf-469a-903f-ead7587d98e9',
        newValue: 'Mr C test',
        note: 'Updated to check event',
        oldValue: 'Mr B Test',
        updatedProperty: 'vetsName'
      }
    ]
  }

  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis()
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should return 200 and the result', async () => {
    getClaim.mockResolvedValue(mockResult)

    const result = await getClaimHandler(mockRequest, mockHapi)

    expect(getClaim).toHaveBeenCalledWith({
      db: mockRequest.db,
      reference: 'REBC-VA4R-TRL7'
    })
    expect(mockHapi.response).toHaveBeenCalledWith(mockResult)
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
    expect(result).toBe(mockHapi)
  })

  it('should rethrow Boom errors', async () => {
    const boomError = Boom.badRequest('Invalid input')
    getClaim.mockRejectedValue(boomError)

    await expect(getClaimHandler(mockRequest, mockHapi)).rejects.toThrow(boomError)

    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: boomError },
      'Failed to get claim'
    )
  })

  it('should wrap non-Boom errors in Boom.internal', async () => {
    const genericError = new Error('Database failure')
    getClaim.mockRejectedValue(genericError)

    await expect(getClaimHandler(mockRequest, mockHapi)).rejects.toThrow(
      Boom.internal(genericError)
    )
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: genericError },
      'Failed to get claim'
    )
  })
})

describe('withdrawClaimHandler', () => {
  const mockRequest = {
    logger: { error: jest.fn(), info: jest.fn(), setBindings: jest.fn() },
    db: {},
    payload: {
      reference: 'REBC-VA4R-TRL7',
      user: 'admin',
      reasonForWithdrawal: 'unintentionalTypingError',
      issueDiscovery: 'customerContactedRPA',
      withdrawalDetails: 'The date of visit was a typo'
    }
  }

  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis()
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('when the claim is withdrawn', () => {
    const withdrawnClaim = { reference: 'REBC-VA4R-TRL7', status: 'WITHDRAWN' }

    beforeEach(() => {
      withdrawClaim.mockResolvedValue(withdrawnClaim)
    })

    it('should withdraw the claim with the reasons from the payload', async () => {
      await withdrawClaimHandler(mockRequest, mockHapi)

      expect(withdrawClaim).toHaveBeenCalledWith({
        db: mockRequest.db,
        reference: 'REBC-VA4R-TRL7',
        user: 'admin',
        withdrawal: {
          reasonForWithdrawal: 'unintentionalTypingError',
          issueDiscovery: 'customerContactedRPA',
          withdrawalDetails: 'The date of visit was a typo'
        }
      })
    })

    it('should respond with the updated claim', async () => {
      await withdrawClaimHandler(mockRequest, mockHapi)

      expect(mockHapi.response).toHaveBeenCalledWith(withdrawnClaim)
    })

    it('should return a 200 status code', async () => {
      const result = await withdrawClaimHandler(mockRequest, mockHapi)

      expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
      expect(result).toBe(mockHapi)
    })
  })

  it('should rethrow Boom errors', async () => {
    const boomError = Boom.conflict('Claim must be in check to be withdrawn')
    withdrawClaim.mockRejectedValue(boomError)

    await expect(withdrawClaimHandler(mockRequest, mockHapi)).rejects.toThrow(boomError)
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: boomError },
      'Failed to withdraw claim'
    )
  })

  it('should wrap non-Boom errors in Boom.internal', async () => {
    const genericError = new Error('Database failure')
    withdrawClaim.mockRejectedValue(genericError)

    await expect(withdrawClaimHandler(mockRequest, mockHapi)).rejects.toThrow(
      Boom.internal(genericError)
    )
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: genericError },
      'Failed to withdraw claim'
    )
  })
})

describe('updateClaimStatusHandler', () => {
  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis(),
    takeover: jest.fn().mockReturnThis()
  }

  beforeEach(() => {
    jest.clearAllMocks()

    getApplication.mockResolvedValueOnce({
      organisation: {
        sbi: '106705779',
        crn: '1100014934',
        frn: '1102569649'
      }
    })
  })

  test.each([
    { status: 'IN_CHECK', useOldWorldTestResults: false },
    { status: 'READY_TO_PAY', useOldWorldTestResults: false },
    { status: 'REJECTED', useOldWorldTestResults: true }
  ])('Update claim status to status $status', async ({ status, useOldWorldTestResults }) => {
    isVisitDateAfterPIHuntAndDairyGoLive.mockImplementationOnce(() => {
      return true
    })
    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'REBC-J9AR-KILQ',
        status,
        user: 'admin'
      }
    }

    getClaimByReference.mockResolvedValueOnce({
      reference: 'REBC-J9AR-KILQ',
      applicationReference: 'AHWR-KJLI-2678',
      data: {
        typeOfLivestock: 'sheep',
        ...(useOldWorldTestResults && { reviewTestResults: 'positive' }),
        ...(!useOldWorldTestResults && { vetVisitsReviewTestResults: 'positive' }),
        dateOfVisit: new Date('2025-04-24T00:00:00.000Z')
      },
      herd: {
        name: 'sheepies'
      },
      type: 'REVIEW'
    })
    updateClaimStatus.mockResolvedValueOnce({
      _id: new ObjectId('691df90a35d046309ef9fe45'),
      reference: 'REBC-J9AR-KILQ',
      status,
      updatedAt: new Date('2025-04-24T08:24:24.092Z'),
      updatedBy: 'user'
    })

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(200)
    expect(updateClaimStatus).toHaveBeenCalledWith({
      db: {},
      reference: 'REBC-J9AR-KILQ',
      status,
      updatedAt: expect.any(Date),
      user: 'admin'
    })
    expect(raiseClaimEvents).toHaveBeenCalledWith(
      {
        message: 'Claim has been updated',
        claim: {
          _id: new ObjectId('691df90a35d046309ef9fe45'),
          id: '691df90a35d046309ef9fe45',
          reference: 'REBC-J9AR-KILQ',
          status,
          updatedAt: new Date('2025-04-24T08:24:24.092Z'),
          updatedBy: 'user'
        },
        note: undefined,
        raisedBy: 'user',
        raisedOn: new Date('2025-04-24T08:24:24.092Z')
      },
      '106705779'
    )
    if (status === STATUS.READY_TO_PAY) {
      expect(publishRequestForPaymentEvent).toHaveBeenCalledWith(mockLogger, {
        reference: 'REBC-J9AR-KILQ',
        sbi: '106705779',
        whichReview: 'sheep',
        isEndemics: true,
        claimType: 'REVIEW',
        dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
        reviewTestResults: 'positive',
        frn: '1102569649',
        optionalPiHuntValue: 'noPiHunt'
      })
    }
    expect(publishStatusChangeEvent).toHaveBeenCalledWith(mockLogger, {
      crn: '1100014934',
      sbi: '106705779',
      agreementReference: 'AHWR-KJLI-2678',
      claimReference: 'REBC-J9AR-KILQ',
      claimAmount: undefined,
      claimStatus: status,
      claimType: 'REVIEW',
      typeOfLivestock: 'sheep',
      reviewTestResults: 'positive',
      dateTime: expect.any(Date),
      herdName: 'sheepies'
    })
  })

  test('Update claim should fail when claim does not exist', async () => {
    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'REBC-J9AR-KILQ',
        status: 'READY_TO_PAY',
        user: 'admin'
      }
    }

    getClaimByReference.mockResolvedValueOnce(null)

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(404)
    expect(updateClaimStatus).not.toHaveBeenCalled()
    expect(raiseClaimEvents).not.toHaveBeenCalled()
    expect(publishStatusChangeEvent).not.toHaveBeenCalled()
    expect(publishRequestForPaymentEvent).not.toHaveBeenCalled()
  })

  test('Update claim should be rejected when the claim is withdrawn', async () => {
    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'REBC-J9AR-KILQ',
        status: 'READY_TO_PAY',
        user: 'admin'
      }
    }

    getClaimByReference.mockResolvedValueOnce({
      reference: 'REBC-J9AR-KILQ',
      status: STATUS.WITHDRAWN
    })

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.response).toHaveBeenCalledWith(
      'Claim has been withdrawn and can no longer be changed'
    )
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.CONFLICT)
    expect(mockHapi.takeover).toHaveBeenCalled()
    expect(updateClaimStatus).not.toHaveBeenCalled()
    expect(raiseClaimEvents).not.toHaveBeenCalled()
    expect(publishStatusChangeEvent).not.toHaveBeenCalled()
    expect(publishRequestForPaymentEvent).not.toHaveBeenCalled()
  })

  test('should update claim and submit payment request when piHunt is yes', async () => {
    isVisitDateAfterPIHuntAndDairyGoLive.mockImplementation(() => {
      return true
    })

    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'REBC-J9AR-KILQ',
        status: 'READY_TO_PAY',
        user: 'some user',
        note: 'updating status'
      }
    }

    getClaimByReference.mockResolvedValueOnce({
      reference: 'REBC-J9AR-KILQ',
      applicationReference: 'AHWR-KJLI-2678',
      data: {
        typeOfLivestock: 'sheep',
        reviewTestResults: 'positive',
        dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
        piHunt: 'yes',
        piHuntAllAnimals: 'yes'
      },
      herd: {
        name: 'sheepies'
      },
      type: 'FOLLOW_UP'
    })
    updateClaimStatus.mockResolvedValueOnce({
      _id: new ObjectId('691df90a35d046309ef9fe45'),
      reference: 'REBC-J9AR-KILQ',
      status: 'READY_TO_PAY',
      updatedAt: new Date('2025-04-24T08:24:24.092Z'),
      updatedBy: 'some user'
    })

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(200)

    expect(updateClaimStatus).toHaveBeenCalledWith({
      db: {},
      reference: 'REBC-J9AR-KILQ',
      status: 'READY_TO_PAY',
      updatedAt: expect.any(Date),
      user: 'some user',
      note: 'updating status'
    })

    expect(publishRequestForPaymentEvent).toHaveBeenCalledWith(mockLogger, {
      reference: 'REBC-J9AR-KILQ',
      sbi: '106705779',
      whichReview: 'sheep',
      isEndemics: true,
      claimType: 'FOLLOW_UP',
      dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
      reviewTestResults: 'positive',
      frn: '1102569649',
      optionalPiHuntValue: 'yesPiHunt'
    })

    expect(publishStatusChangeEvent).toHaveBeenCalled()
  })

  test('should update claim and submit payment request when piHunt is yes and piHuntRecommended is yes for negative review', async () => {
    isVisitDateAfterPIHuntAndDairyGoLive.mockImplementation(() => {
      return true
    })

    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'REBC-J9AR-KILQ',
        status: 'READY_TO_PAY',
        user: 'some user',
        note: 'updating status'
      }
    }

    getClaimByReference.mockResolvedValueOnce({
      reference: 'REBC-J9AR-KILQ',
      applicationReference: 'AHWR-KJLI-2678',
      data: {
        typeOfLivestock: 'sheep',
        dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
        reviewTestResults: 'negative',
        piHunt: 'yes',
        piHuntAllAnimals: 'yes',
        piHuntRecommended: 'yes',
        testResults: 'negative'
      },
      herd: {
        name: 'sheepies'
      },
      type: 'FOLLOW_UP'
    })
    updateClaimStatus.mockResolvedValueOnce({
      _id: new ObjectId('691df90a35d046309ef9fe45'),
      reference: 'REBC-J9AR-KILQ',
      status: 'READY_TO_PAY',
      updatedAt: new Date('2025-04-24T08:24:24.092Z'),
      updatedBy: 'some user'
    })

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(200)

    expect(updateClaimStatus).toHaveBeenCalledWith({
      db: {},
      reference: 'REBC-J9AR-KILQ',
      status: 'READY_TO_PAY',
      updatedAt: expect.any(Date),
      user: 'some user',
      note: 'updating status'
    })

    expect(publishRequestForPaymentEvent).toHaveBeenCalledWith(mockLogger, {
      reference: 'REBC-J9AR-KILQ',
      sbi: '106705779',
      whichReview: 'sheep',
      isEndemics: true,
      claimType: 'FOLLOW_UP',
      dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
      reviewTestResults: 'negative',
      frn: '1102569649',
      optionalPiHuntValue: 'yesPiHunt'
    })

    expect(publishStatusChangeEvent).toHaveBeenCalled()
  })

  test('should update claim and submit payment request when piHunt is no', async () => {
    isVisitDateAfterPIHuntAndDairyGoLive.mockImplementation(() => {
      return true
    })

    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'REBC-J9AR-KILQ',
        status: 'READY_TO_PAY',
        user: 'some user',
        note: 'updating status'
      }
    }

    getClaimByReference.mockResolvedValueOnce({
      reference: 'REBC-J9AR-KILQ',
      applicationReference: 'AHWR-KJLI-2678',
      data: {
        typeOfLivestock: 'sheep',
        dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
        reviewTestResults: 'positive',
        piHunt: 'no',
        piHuntAllAnimals: 'no'
      },
      herd: {
        name: 'sheepies'
      },
      type: 'FOLLOW_UP'
    })
    updateClaimStatus.mockResolvedValueOnce({
      _id: new ObjectId('691df90a35d046309ef9fe45'),
      reference: 'REBC-J9AR-KILQ',
      status: 'READY_TO_PAY',
      updatedAt: new Date('2025-04-24T08:24:24.092Z'),
      updatedBy: 'some user'
    })

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(200)

    expect(updateClaimStatus).toHaveBeenCalled()

    expect(publishRequestForPaymentEvent).toHaveBeenCalledWith(mockLogger, {
      reference: 'REBC-J9AR-KILQ',
      sbi: '106705779',
      whichReview: 'sheep',
      isEndemics: true,
      claimType: 'FOLLOW_UP',
      dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
      reviewTestResults: 'positive',
      frn: '1102569649',
      optionalPiHuntValue: 'noPiHunt'
    })

    expect(publishStatusChangeEvent).toHaveBeenCalled()
  })

  test('should update claim and submit payment request when optionalPiHunt not in play', async () => {
    isVisitDateAfterPIHuntAndDairyGoLive.mockImplementation(() => {
      return false
    })

    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'REBC-J9AR-KILQ',
        status: 'READY_TO_PAY',
        user: 'some user',
        note: 'updating status'
      }
    }

    getClaimByReference.mockResolvedValueOnce({
      reference: 'REBC-J9AR-KILQ',
      applicationReference: 'AHWR-KJLI-2678',
      data: {
        typeOfLivestock: 'sheep',
        dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
        reviewTestResults: 'positive',
        piHunt: 'no',
        piHuntAllAnimals: 'no'
      },
      type: 'FOLLOW_UP'
    })
    updateClaimStatus.mockResolvedValueOnce({
      _id: new ObjectId('691df90a35d046309ef9fe45'),
      reference: 'REBC-J9AR-KILQ',
      status: 'READY_TO_PAY',
      updatedAt: new Date('2025-04-24T08:24:24.092Z'),
      updatedBy: 'some user'
    })

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(200)

    expect(updateClaimStatus).toHaveBeenCalled()

    expect(publishRequestForPaymentEvent).toHaveBeenCalledWith(mockLogger, {
      reference: 'REBC-J9AR-KILQ',
      sbi: '106705779',
      whichReview: 'sheep',
      isEndemics: true,
      claimType: 'FOLLOW_UP',
      dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
      reviewTestResults: 'positive',
      frn: '1102569649'
    })

    expect(publishStatusChangeEvent).toHaveBeenCalled()
  })

  test('should do nothing and return no content when status is the same as one already on claim', async () => {
    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'REBC-J9AR-KILQ',
        status: 'READY_TO_PAY',
        user: 'some user',
        note: 'updating status'
      }
    }

    getClaimByReference.mockResolvedValueOnce({
      reference: 'REBC-J9AR-KILQ',
      applicationReference: 'AHWR-KJLI-2678',
      data: {
        typeOfLivestock: 'sheep',
        dateOfVisit: new Date('2025-04-24T00:00:00.000Z'),
        reviewTestResults: 'positive',
        piHunt: 'no',
        piHuntAllAnimals: 'no'
      },
      status: 'READY_TO_PAY',
      type: 'FOLLOW_UP'
    })

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(204)

    expect(updateClaimStatus).not.toHaveBeenCalled()

    expect(publishRequestForPaymentEvent).not.toHaveBeenCalled()

    expect(publishStatusChangeEvent).not.toHaveBeenCalled()
  })

  test('Update claim status to status "READY_TO_PAY" for poultry', async () => {
    const mockLogger = { error: jest.fn(), info: jest.fn() }
    const mockRequest = {
      logger: mockLogger,
      db: {},
      payload: {
        reference: 'PORE-CH1C-K3NS',
        status: 'READY_TO_PAY',
        user: 'admin'
      }
    }

    getClaimByReference.mockResolvedValueOnce({
      reference: 'PORE-CH1C-K3NS',
      applicationReference: 'POUL-CH1C-K3NS',
      data: {
        typesOfPoultry: ['ducks']
      },
      herd: {
        name: 'test site 1'
      },
      type: 'REVIEW'
    })
    updateClaimStatus.mockResolvedValueOnce({
      _id: new ObjectId('691df90a35d046309ef9fe46'),
      reference: 'PORE-CH1C-K3NS',
      status: 'READY_TO_PAY',
      updatedAt: new Date('2026-04-24T08:24:24.092Z'),
      updatedBy: 'user'
    })

    await updateClaimStatusHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(200)
    expect(updateClaimStatus).toHaveBeenCalledWith({
      db: {},
      reference: 'PORE-CH1C-K3NS',
      status: 'READY_TO_PAY',
      updatedAt: expect.any(Date),
      user: 'admin'
    })
    expect(raiseClaimEvents).toHaveBeenCalledWith(
      {
        message: 'Claim has been updated',
        claim: {
          _id: new ObjectId('691df90a35d046309ef9fe46'),
          id: '691df90a35d046309ef9fe46',
          reference: 'PORE-CH1C-K3NS',
          status: 'READY_TO_PAY',
          updatedAt: new Date('2026-04-24T08:24:24.092Z'),
          updatedBy: 'user'
        },
        note: undefined,
        raisedBy: 'user',
        raisedOn: new Date('2026-04-24T08:24:24.092Z')
      },
      '106705779'
    )
    expect(publishStatusChangeEvent).toHaveBeenCalledWith(mockLogger, {
      crn: '1100014934',
      sbi: '106705779',
      agreementReference: 'POUL-CH1C-K3NS',
      claimReference: 'PORE-CH1C-K3NS',
      claimAmount: undefined,
      claimStatus: 'READY_TO_PAY',
      claimType: 'REVIEW',
      typesOfPoultry: ['ducks'],
      dateTime: expect.any(Date),
      herdName: 'test site 1'
    })
    expect(publishRequestForPaymentEvent).toHaveBeenCalledWith(mockLogger, {
      whichReview: 'poultry',
      reference: 'PORE-CH1C-K3NS',
      sbi: '106705779',
      frn: '1102569649'
    })
  })
})

describe('updateClaimDataHandler', () => {
  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis(),
    takeover: jest.fn().mockReturnThis()
  }

  const mockLogger = { error: jest.fn(), info: jest.fn(), setBindings: jest.fn() }

  beforeEach(() => {
    jest.clearAllMocks()

    getApplication.mockResolvedValueOnce({
      organisation: {
        sbi: '106705779',
        crn: '1100014934',
        frn: '1102569649'
      }
    })
  })

  test('should return 404 when claim is not found', async () => {
    const mockRequest = {
      logger: mockLogger,
      db: {},
      params: { reference: 'FUBC-JTTU-SDQ7' },
      payload: {
        vetsName: 'New Vet',
        user: 'tester',
        note: 'Changed vet name'
      }
    }
    getClaimByReference.mockResolvedValue(null)

    await updateClaimDataHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(404)
  })

  test('should reject the update when the claim is withdrawn', async () => {
    const mockRequest = {
      logger: mockLogger,
      db: {},
      params: { reference: 'FUBC-JTTU-SDQ7' },
      payload: {
        vetsName: 'New Vet',
        user: 'tester',
        note: 'Changed vet name'
      }
    }
    getClaimByReference.mockResolvedValue({
      status: STATUS.WITHDRAWN,
      data: { vetsName: 'Old Vet' }
    })

    await updateClaimDataHandler(mockRequest, mockHapi)

    expect(mockHapi.response).toHaveBeenCalledWith(
      'Claim has been withdrawn and can no longer be changed'
    )
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.CONFLICT)
    expect(mockHapi.takeover).toHaveBeenCalled()
    expect(updateClaimData).not.toHaveBeenCalled()
    expect(claimDataUpdateEvent).not.toHaveBeenCalled()
  })

  test('should return 204 when no data changes', async () => {
    const mockDb = {}
    const mockRequest = {
      logger: mockLogger,
      db: mockDb,
      params: { reference: 'FUBC-JTTU-SDQ7' },
      payload: {
        vetsName: 'New Vet',
        user: 'tester',
        note: 'Changed vet name'
      }
    }
    getClaimByReference.mockResolvedValue({
      data: { vetsName: 'New Vet' }
    })

    await updateClaimDataHandler(mockRequest, mockHapi)

    expect(mockHapi.code).toHaveBeenCalledWith(204)
    expect(updateClaimData).not.toHaveBeenCalled()
    expect(claimDataUpdateEvent).not.toHaveBeenCalled()
  })

  test('should return 204 and update the claim when data has changed', async () => {
    const mockDb = {}
    const mockRequest = {
      logger: mockLogger,
      db: mockDb,
      params: { reference: 'FUBC-JTTU-SDQ7' },
      payload: {
        vetsName: 'New Vet',
        user: 'tester',
        note: 'Changed vet name'
      }
    }

    getClaimByReference.mockResolvedValue({
      data: { vetsName: 'Old Vet' },
      applicationReference: 'IAHW-G3CL-V59P'
    })
    updateClaimData.mockResolvedValue({
      applicationReference: 'IAHW-G3CL-V59P'
    })
    findApplication.mockResolvedValue({
      organisation: { sbi: '123456789' }
    })

    await updateClaimDataHandler(mockRequest, mockHapi)

    expect(updateClaimData).toHaveBeenCalledWith({
      db: mockDb,
      reference: 'FUBC-JTTU-SDQ7',
      updatedProperty: 'vetsName',
      newValue: 'New Vet',
      oldValue: 'Old Vet',
      note: 'Changed vet name',
      user: 'tester',
      updatedAt: expect.any(Date)
    })
    expect(claimDataUpdateEvent).toHaveBeenCalledWith(
      {
        applicationReference: 'IAHW-G3CL-V59P',
        reference: 'FUBC-JTTU-SDQ7',
        updatedProperty: 'vetsName',
        newValue: 'New Vet',
        oldValue: 'Old Vet',
        note: 'Changed vet name'
      },
      'claim-vetName',
      'tester',
      expect.any(Date),
      '123456789'
    )
    expect(mockHapi.code).toHaveBeenCalledWith(204)
  })
})

describe('getWithdrawalRequestHandler', () => {
  beforeEach(() => {
    config.set('withdrawalRequestEnabled', true)
  })

  const mockRequest = {
    logger: { error: jest.fn(), info: jest.fn() },
    db: {},
    params: {
      reference: 'REBC-VA4R-TRL7'
    }
  }
  const mockResult = {
    claimReference: 'REBC-VA4R-TRL7',
    agreementReference: 'IAHW-1234-APP1',
    sbi: '123456789',
    reasonForWithdrawal: 'unintentionalTypingError',
    issueDiscovery: 'customerContactedRPA',
    withdrawalDetails: 'The date of visit was a typo'
  }

  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis()
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should return 200 and the result', async () => {
    getWithdrawalRequestByClaimReference.mockResolvedValue(mockResult)

    const result = await getWithdrawalRequestHandler(mockRequest, mockHapi)

    expect(getWithdrawalRequestByClaimReference).toHaveBeenCalledWith({
      db: mockRequest.db,
      claimReference: 'REBC-VA4R-TRL7'
    })
    expect(mockHapi.response).toHaveBeenCalledWith(mockResult)
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
    expect(result).toBe(mockHapi)
  })

  it('should rethrow Boom errors', async () => {
    const boomError = Boom.badRequest('Invalid input')
    getWithdrawalRequestByClaimReference.mockRejectedValue(boomError)

    await expect(getWithdrawalRequestHandler(mockRequest, mockHapi)).rejects.toThrow(boomError)

    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: boomError },
      'Failed to get withdrawal request'
    )
  })

  it('should wrap non-Boom errors in Boom.internal', async () => {
    const genericError = new Error('Database failure')
    getWithdrawalRequestByClaimReference.mockRejectedValue(genericError)

    await expect(getWithdrawalRequestHandler(mockRequest, mockHapi)).rejects.toThrow(
      Boom.internal(genericError)
    )
    expect(mockRequest.logger.error).toHaveBeenCalledWith(
      { error: genericError },
      'Failed to get withdrawal request'
    )
  })

  it('should return 404 when withdrawalRequestEnabled is false', async () => {
    config.set('withdrawalRequestEnabled', false)

    await expect(getWithdrawalRequestHandler(mockRequest, mockHapi)).rejects.toMatchObject({
      isBoom: true,
      output: { statusCode: 404 }
    })

    expect(getWithdrawalRequestByClaimReference).not.toHaveBeenCalled()
  })
})

describe('processWithdrawalClaimHandler', () => {
  const mockHapi = {
    response: jest.fn().mockReturnThis(),
    code: jest.fn().mockReturnThis(),
    takeover: jest.fn().mockReturnThis()
  }

  const claim = {
    reference: 'REBC-VA4R-TRL7',
    applicationReference: 'AHWR-KJLI-2678',
    type: 'REVIEW',
    status: 'IN_CHECK',
    data: {
      typeOfLivestock: 'sheep',
      reviewTestResults: 'positive',
      dateOfVisit: new Date('2025-04-24T00:00:00.000Z')
    },
    herd: { name: 'sheepies' }
  }

  const buildRequest = (changeDecision) => ({
    logger: { error: jest.fn(), info: jest.fn() },
    db: {},
    payload: {
      reference: 'REBC-VA4R-TRL7',
      changeDecision,
      user: 'approver-user'
    }
  })

  beforeEach(() => {
    jest.clearAllMocks()

    getApplication.mockResolvedValue({
      organisation: {
        sbi: '106705779',
        crn: '1100014934',
        frn: '1102569649'
      }
    })
    updateClaimStatus.mockResolvedValue({
      _id: new ObjectId('691df90a35d046309ef9fe45'),
      reference: 'REBC-VA4R-TRL7',
      status: STATUS.WITHDRAWN,
      updatedAt: new Date('2025-04-24T08:24:24.092Z'),
      updatedBy: 'approver-user'
    })
  })

  it('should return 404 when the claim does not exist', async () => {
    getClaimByReference.mockResolvedValue(null)

    await processWithdrawalClaimHandler(buildRequest('APPROVED'), mockHapi)

    expect(mockHapi.response).toHaveBeenCalledWith('Not Found')
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.NOT_FOUND)
    expect(mockHapi.takeover).toHaveBeenCalled()
    expect(updateClaimStatus).not.toHaveBeenCalled()
    expect(updateWithdrawalRequest).not.toHaveBeenCalled()
  })

  it('should return 409 when the claim is already withdrawn', async () => {
    getClaimByReference.mockResolvedValue({ ...claim, status: STATUS.WITHDRAWN })

    await processWithdrawalClaimHandler(buildRequest('APPROVED'), mockHapi)

    expect(mockHapi.response).toHaveBeenCalledWith(
      'Claim has been withdrawn and can no longer be changed'
    )
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.CONFLICT)
    expect(mockHapi.takeover).toHaveBeenCalled()
    expect(updateClaimStatus).not.toHaveBeenCalled()
    expect(updateWithdrawalRequest).not.toHaveBeenCalled()
  })

  it('should withdraw the claim and mark the request approved when the decision is APPROVED', async () => {
    getClaimByReference.mockResolvedValue(claim)

    await processWithdrawalClaimHandler(buildRequest('APPROVED'), mockHapi)

    expect(updateClaimStatus).toHaveBeenCalledWith({
      db: {},
      reference: 'REBC-VA4R-TRL7',
      status: STATUS.WITHDRAWN,
      updatedAt: expect.any(Date),
      user: 'approver-user',
      note: 'Withdrawal request approved',
      isWithdrawalRequested: false
    })
    expect(updateWithdrawalRequest).toHaveBeenCalledWith({
      db: {},
      reference: 'REBC-VA4R-TRL7',
      status: 'APPROVED',
      updatedBy: 'approver-user'
    })
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
  })

  describe('claim withdrawn event', () => {
    const withdrawalRequest = {
      reasonForChange: 'unintentionalTypingError',
      issueDiscovery: 'customerContactedRPA',
      changeDetails: `${'a'.repeat(5000)}, "quoted"\nsecond line`
    }

    beforeEach(() => {
      config.set('withdrawalRequestEnabled', true)
      getClaimByReference.mockResolvedValue(claim)
      getWithdrawalRequestByClaimReference.mockResolvedValue(withdrawalRequest)
    })

    afterEach(() => {
      config.set('withdrawalRequestEnabled', false)
    })

    it('should be raised with the exact details entered when the request is approved', async () => {
      await processWithdrawalClaimHandler(buildRequest('APPROVED'), mockHapi)

      expect(getWithdrawalRequestByClaimReference).toHaveBeenCalledWith({
        db: {},
        claimReference: 'REBC-VA4R-TRL7'
      })
      expect(raiseClaimWithdrawnEvent).toHaveBeenCalledTimes(1)
      expect(raiseClaimWithdrawnEvent).toHaveBeenCalledWith({
        raisedBy: 'approver-user',
        raisedOn: '2025-04-24T08:24:24.092Z',
        sbi: '106705779',
        data: {
          reference: 'REBC-VA4R-TRL7',
          applicationReference: 'AHWR-KJLI-2678',
          status: STATUS.WITHDRAWN,
          withdrawalReason: 'unintentionalTypingError',
          withdrawalDiscoveryMethod: 'customerContactedRPA',
          withdrawalDetails: withdrawalRequest.changeDetails
        }
      })
    })

    it('should still be raised when no stored request is found', async () => {
      getWithdrawalRequestByClaimReference.mockResolvedValue(null)

      await processWithdrawalClaimHandler(buildRequest('APPROVED'), mockHapi)

      expect(raiseClaimWithdrawnEvent).toHaveBeenCalledTimes(1)
      expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
    })

    it('should not be raised when the request is rejected', async () => {
      await processWithdrawalClaimHandler(buildRequest(STATUS.REJECTED), mockHapi)

      expect(raiseClaimWithdrawnEvent).not.toHaveBeenCalled()
    })

    it('should not be raised when withdrawalRequestEnabled is off', async () => {
      config.set('withdrawalRequestEnabled', false)

      await processWithdrawalClaimHandler(buildRequest('APPROVED'), mockHapi)

      expect(raiseClaimWithdrawnEvent).not.toHaveBeenCalled()
    })
  })

  it('should keep the claim in check and mark the request rejected when the decision is REJECTED', async () => {
    getClaimByReference.mockResolvedValue(claim)

    await processWithdrawalClaimHandler(buildRequest(STATUS.REJECTED), mockHapi)

    expect(updateWithdrawalRequest).toHaveBeenCalledWith({
      db: {},
      reference: 'REBC-VA4R-TRL7',
      status: STATUS.REJECTED,
      updatedBy: 'approver-user'
    })
    expect(updateClaimStatus).toHaveBeenCalledWith({
      db: {},
      reference: 'REBC-VA4R-TRL7',
      status: STATUS.IN_CHECK,
      updatedAt: expect.any(Date),
      user: 'approver-user',
      note: 'Withdrawal request rejected',
      isWithdrawalRequested: false
    })
    expect(mockHapi.code).toHaveBeenCalledWith(StatusCodes.OK)
  })

  it('should propagate errors from the repository calls', async () => {
    getClaimByReference.mockResolvedValue(claim)
    updateWithdrawalRequest.mockRejectedValue(new Error('Database error'))

    await expect(
      processWithdrawalClaimHandler(buildRequest(STATUS.REJECTED), mockHapi)
    ).rejects.toThrow('Database error')
  })
})
