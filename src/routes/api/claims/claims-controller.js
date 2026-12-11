import { StatusCodes } from 'http-status-codes'
import Boom from '@hapi/boom'
import { processClaim, isURNNumberUnique, getClaim, withdrawClaim } from './claims-service.js'
import {
  getClaimByReference,
  getClaimsCount,
  updateClaimData,
  updateClaimStatus
} from '../../../repositories/claim-repository.js'
import { findApplication, getApplication } from '../../../repositories/application-repository.js'
import { raiseClaimEvents, raiseClaimWithdrawnEvent } from '../../../event-publisher/index.js'
import {
  publishRequestForPaymentEvent,
  publishStatusChangeEvent
} from '../../../messaging/publish-outbound-notification.js'
import { isVisitDateAfterPIHuntAndDairyGoLive } from '../../../lib/context-helper.js'
import { piHunt } from '../../../constants/index.js'
import {
  STATUS,
  TYPE_OF_LIVESTOCK,
  UNNAMED_FLOCK,
  UNNAMED_HERD,
  getScheme,
  POULTRY_SCHEME
} from 'ffc-ahwr-common-library'
import { claimDataUpdateEvent } from '../../../event-publisher/claim-data-update-event.js'
import {
  getWithdrawalRequestByClaimReference,
  updateWithdrawalRequest
} from '../../../repositories/withdrawal-request-repository.js'
import { config } from '../../../config/config.js'

export const createClaimHandler = async (request, h) => {
  try {
    const { payload, logger, db } = request

    const claim = await processClaim({ payload, logger, db })

    return h.response(claim).code(StatusCodes.OK)
  } catch (error) {
    request.logger.error({ error }, 'Failed to create claim')

    if (Boom.isBoom(error)) {
      throw error
    }

    throw Boom.internal(error)
  }
}

export const isURNUniqueHandler = async (request, h) => {
  try {
    const { sbi, laboratoryURN } = request.payload
    const { includeWithdrawns } = request.query

    const result = await isURNNumberUnique({
      db: request.db,
      sbi,
      laboratoryURN,
      includeWithdrawns
    })

    return h.response(result).code(StatusCodes.OK)
  } catch (error) {
    request.logger.error({ error }, 'Failed to check if URN is unique')

    if (Boom.isBoom(error)) {
      throw error
    }

    throw Boom.internal(error)
  }
}

export const getClaimsCountHandler = async (request, h) => {
  try {
    const { cph, herdId, scheme, includeWithdrawns } = request.query

    const count = await getClaimsCount({
      db: request.db,
      cph,
      herdId,
      scheme,
      includeWithdrawns
    })

    const response = {
      count
    }

    return h.response(response).code(StatusCodes.OK)
  } catch (error) {
    request.logger.error({ error }, 'Failed to retrieve claims count')

    if (Boom.isBoom(error)) {
      throw error
    }

    throw Boom.internal(error)
  }
}

export const getClaimHandler = async (request, h) => {
  try {
    const { reference } = request.params

    const result = await getClaim({
      db: request.db,
      reference
    })

    return h.response(result).code(StatusCodes.OK)
  } catch (error) {
    request.logger.error({ error }, 'Failed to get claim')

    if (Boom.isBoom(error)) {
      throw error
    }

    throw Boom.internal(error)
  }
}

export const withdrawClaimHandler = async (request, h) => {
  try {
    const { reference, user, reasonForWithdrawal, issueDiscovery, withdrawalDetails } =
      request.payload

    request.logger.setBindings({ reference })

    const withdrawnClaim = await withdrawClaim({
      db: request.db,
      reference,
      user,
      withdrawal: { reasonForWithdrawal, issueDiscovery, withdrawalDetails }
    })

    return h.response(withdrawnClaim).code(StatusCodes.OK)
  } catch (error) {
    request.logger.error({ error }, 'Failed to withdraw claim')

    if (Boom.isBoom(error)) {
      throw error
    }

    throw Boom.internal(error)
  }
}

const respondClaimWithdrawn = (h) =>
  h
    .response('Claim has been withdrawn and can no longer be changed')
    .code(StatusCodes.CONFLICT)
    .takeover()

export const updateClaimStatusHandler = async (request, h) => {
  const { reference, status, note, user } = request.payload
  const { db, logger } = request

  const claim = await getClaimByReference(db, reference)
  if (!claim) {
    return h.response('Not Found').code(StatusCodes.NOT_FOUND).takeover()
  }

  if (claim.status === STATUS.WITHDRAWN) {
    return respondClaimWithdrawn(h)
  }

  const context = await getClaimContext(db, claim)

  if (claim.status === status) {
    logger.info(`Claim ${reference} already has status ${status}, no update needed.`)
    return h.response().code(StatusCodes.NO_CONTENT)
  }

  await updateClaim(db, {
    reference,
    status,
    user,
    note,
    claim,
    logger,
    ...context
  })

  return h.response().code(StatusCodes.OK)
}

export const updateClaimDataHandler = async (request, h) => {
  const { reference } = request.params
  const { note, user, ...dataPayload } = request.payload
  const { db } = request

  request.logger.setBindings({ reference, dataPayload })

  const claim = await getClaimByReference(db, reference)
  if (claim === null) {
    return h.response('Not Found').code(StatusCodes.NOT_FOUND).takeover()
  }

  if (claim.status === STATUS.WITHDRAWN) {
    return respondClaimWithdrawn(h)
  }

  const [updatedProperty, newValue] = Object.entries(dataPayload)
    .filter(([key, value]) =>
      key === 'dateOfVisit'
        ? value.getTime() !== claim.data.dateOfVisit?.getTime()
        : value !== claim.data[key]
    )
    .flat()

  if (updatedProperty === undefined && newValue === undefined) {
    return h.response().code(StatusCodes.NO_CONTENT)
  }

  const oldValue = claim.data[updatedProperty]
  const updatedAt = new Date()

  const updatedClaim = await updateClaimData({
    db,
    reference,
    updatedProperty,
    newValue,
    oldValue,
    note,
    user,
    updatedAt
  })

  const application = await findApplication(db, updatedClaim.applicationReference)

  const eventData = {
    applicationReference: updatedClaim.applicationReference,
    reference,
    updatedProperty,
    newValue,
    oldValue,
    note
  }
  await claimDataUpdateEvent(
    eventData,
    `claim-${convertUpdatedPropertyToStandardType(updatedProperty)}`,
    user,
    updatedAt,
    application.organisation.sbi
  )

  return h.response().code(StatusCodes.NO_CONTENT)
}

const convertUpdatedPropertyToStandardType = (updatedProperty) => {
  switch (updatedProperty) {
    case 'vetsName':
      return 'vetName'
    case 'vetRCVSNumber':
      return 'vetRcvs'
    case 'dateOfVisit':
      return 'visitDate'
    default:
      return updatedProperty
  }
}

const getOptionalPiHuntValue = (claim) => {
  let optionalPiHuntValue

  if (isVisitDateAfterPIHuntAndDairyGoLive(claim.data.dateOfVisit)) {
    optionalPiHuntValue =
      claim.data.piHunt === piHunt.yes && claim.data.piHuntAllAnimals === piHunt.yes
        ? 'yesPiHunt'
        : 'noPiHunt'
  }

  return optionalPiHuntValue
}

const getUnnamedHerdValueByTypeOfLivestock = (typeOfLivestock) =>
  typeOfLivestock === TYPE_OF_LIVESTOCK.SHEEP ? UNNAMED_FLOCK : UNNAMED_HERD

const getClaimContext = async (db, claim) => {
  const {
    amount,
    typeOfLivestock,
    typesOfPoultry,
    reviewTestResults,
    vetVisitsReviewTestResults,
    piHuntRecommended,
    piHuntAllAnimals
  } = claim.data || {}

  const { applicationReference, type } = claim

  const application = await getApplication({
    db,
    reference: applicationReference
  })

  const { crn, frn, sbi } = application.organisation || {}

  return {
    amount,
    typeOfLivestock,
    typesOfPoultry,
    reviewTestResults,
    vetVisitsReviewTestResults,
    piHuntRecommended,
    piHuntAllAnimals,
    applicationReference,
    type,
    crn,
    frn,
    sbi
  }
}

export const getWithdrawalRequestHandler = async (request, h) => {
  if (!config.get('withdrawalRequestEnabled')) {
    throw Boom.notFound('Withdrawal request is not enabled')
  }

  try {
    const { reference } = request.params
    const result = await getWithdrawalRequestByClaimReference({
      db: request.db,
      claimReference: reference
    })

    if (!result) {
      throw Boom.notFound('Withdrawal request not found')
    }
    return h.response(result).code(StatusCodes.OK)
  } catch (error) {
    request.logger.error({ error }, 'Failed to get withdrawal request')

    if (Boom.isBoom(error)) {
      throw error
    }

    throw Boom.internal(error)
  }
}

export const processWithdrawalClaimHandler = async (request, h) => {
  const { reference, changeDecision, user } = request.payload
  const { db, logger } = request

  const claim = await getClaimByReference(db, reference)
  if (!claim) {
    return h.response('Not Found').code(StatusCodes.NOT_FOUND).takeover()
  }

  if (claim.status === STATUS.WITHDRAWN) {
    return respondClaimWithdrawn(h)
  }

  const context = await getClaimContext(db, claim)

  if (changeDecision === 'APPROVED') {
    const updatedClaim = await updateClaim(db, {
      reference,
      status: STATUS.WITHDRAWN,
      user,
      note: 'Withdrawal request approved',
      claim,
      logger,
      isWithdrawalRequested: false,
      ...context
    })
    //update the withdrawrequest collection
    await updateWithdrawalRequest({
      db,
      reference,
      status: 'APPROVED',
      updatedBy: user
    })

    if (config.get('withdrawalRequestEnabled')) {
      const withdrawalRequest = await getWithdrawalRequestByClaimReference({
        db,
        claimReference: reference
      })
      await raiseClaimWithdrawnEvent({
        raisedBy: updatedClaim.updatedBy,
        raisedOn: updatedClaim.updatedAt.toISOString(),
        sbi: context.sbi,
        data: {
          reference,
          applicationReference: context.applicationReference,
          status: updatedClaim.status,
          withdrawalReason: withdrawalRequest?.reasonForChange,
          withdrawalDiscoveryMethod: withdrawalRequest?.issueDiscovery,
          withdrawalDetails: withdrawalRequest?.changeDetails
        }
      })
    }
  } else {
    //update the withdrawrequest collection
    await updateWithdrawalRequest({
      db,
      reference,
      status: STATUS.REJECTED,
      updatedBy: user
    })
    await updateClaimStatus({
      db,
      reference,
      status: STATUS.IN_CHECK,
      user,
      updatedAt: new Date(),
      note: 'Withdrawal request rejected',
      isWithdrawalRequested: false
    })
  }

  return h.response().code(StatusCodes.OK)
}

const buildStatusChangeMessageBody = (claimData) => {
  const {
    claim,
    crn,
    sbi,
    applicationReference,
    reference,
    status,
    type,
    typesOfPoultry,
    typeOfLivestock,
    reviewTestResults,
    vetVisitsReviewTestResults,
    piHuntRecommended,
    piHuntAllAnimals,
    amount
  } = claimData

  const messageBody = {
    crn,
    sbi,
    agreementReference: applicationReference,
    claimReference: reference,
    claimStatus: status,
    claimType: type,
    claimAmount: amount,
    dateTime: new Date()
  }

  if (getScheme(applicationReference) === POULTRY_SCHEME) {
    return { ...messageBody, typesOfPoultry, herdName: claim.herd.name }
  }

  return {
    ...messageBody,
    typeOfLivestock,
    reviewTestResults: reviewTestResults ?? vetVisitsReviewTestResults,
    piHuntRecommended,
    piHuntAllAnimals,
    herdName: claim.herd?.name ?? getUnnamedHerdValueByTypeOfLivestock(typeOfLivestock)
  }
}

const buildRequestForPaymentMessageBody = (claimData) => {
  const {
    claim,
    sbi,
    frn,
    applicationReference,
    reference,
    typeOfLivestock,
    reviewTestResults,
    vetVisitsReviewTestResults
  } = claimData

  if (getScheme(applicationReference) === POULTRY_SCHEME) {
    return {
      whichReview: 'poultry',
      reference,
      sbi,
      frn
    }
  }

  return {
    reference,
    sbi,
    whichReview: typeOfLivestock,
    isEndemics: true,
    claimType: claim.type,
    dateOfVisit: claim.data.dateOfVisit,
    reviewTestResults: reviewTestResults ?? vetVisitsReviewTestResults,
    frn,
    optionalPiHuntValue: getOptionalPiHuntValue(claim)
  }
}

async function updateClaim(db, claimData) {
  const { reference, status, user, note, sbi, logger } = claimData

  const updatedClaim = await updateClaimStatus({
    db,
    reference,
    status,
    user,
    updatedAt: new Date(),
    note,
    isWithdrawalRequested: claimData.isWithdrawalRequested
  })

  await raiseClaimEvents(
    {
      message: 'Claim has been updated',
      claim: { ...updatedClaim, id: updatedClaim._id.toString() },
      note,
      raisedBy: updatedClaim.updatedBy,
      raisedOn: updatedClaim.updatedAt
    },
    sbi
  )

  await publishStatusChangeEvent(logger, buildStatusChangeMessageBody(claimData))

  if (status === STATUS.READY_TO_PAY) {
    await publishRequestForPaymentEvent(logger, buildRequestForPaymentMessageBody(claimData))
  }

  return updatedClaim
}
