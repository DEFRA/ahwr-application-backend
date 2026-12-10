import joi from 'joi'
import { claimSearchPayloadSchema } from '../schema/search-payload.schema.js'
import { StatusCodes } from 'http-status-codes'
import { searchClaims } from '../../../repositories/claim/claim-search-repository.js'
import { POULTRY_SCHEME, AHWR_SCHEME } from 'ffc-ahwr-common-library'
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

export const claimsHandlers = [
  {
    method: 'GET',
    path: '/api/claims/{reference}',
    options: {
      description: 'Get a claim by reference',
      validate: {
        params: joi.object({
          reference: joi.string().required()
        })
      },
      handler: getClaimHandler
    }
  },
  {
    method: 'POST',
    path: '/api/claims/search',
    options: {
      description: 'Search for claims based on search criteria',
      validate: {
        payload: joi.object(claimSearchPayloadSchema),
        failAction: async (request, h, err) => {
          request.logger.setBindings({ error: err })
          return h.response({ err }).code(StatusCodes.BAD_REQUEST).takeover()
        }
      },
      handler: async (request, h) => {
        const {
          search,
          status,
          offset,
          limit,
          sort,
          agreementType,
          claimType,
          dateFrom,
          dateTo,
          species,
          flag
        } = request.payload
        const { total, claims } = await searchClaims(
          request.db,
          { search, status, agreementType, claimType, dateFrom, dateTo, species, flag },

          offset,
          limit,
          sort
        )
        return h.response({ total, claims }).code(StatusCodes.OK)
      }
    }
  },
  {
    method: 'POST',
    path: '/api/claims/is-urn-unique',
    options: {
      description: 'Check a claim URN is unique',
      validate: {
        query: joi.object({
          includeWithdrawns: joi.boolean().default(false)
        }),
        payload: joi.object({
          sbi: joi.string().required(),
          laboratoryURN: joi.string().required()
        })
      },
      handler: isURNUniqueHandler
    }
  },
  {
    method: 'GET',
    path: '/api/claims/count',
    options: {
      description: 'Retrieve count of claims',
      validate: {
        query: joi.object({
          cph: joi.string().optional(),
          herdId: joi.string().optional(),
          scheme: joi.string().valid(POULTRY_SCHEME, AHWR_SCHEME).optional(),
          includeWithdrawns: joi.boolean().optional().default(false)
        })
      },
      handler: getClaimsCountHandler
    }
  },
  {
    method: 'POST',
    path: '/api/claims',
    options: {
      description: 'Create a new claim',
      handler: createClaimHandler
    }
  },
  {
    method: 'POST',
    path: '/api/claims/withdraw',
    options: {
      description: 'Withdraw a claim',
      validate: {
        payload: joi.object({
          reference: joi.string().required(),
          user: joi.string().required(),
          reasonForWithdrawal: joi.string().required(),
          issueDiscovery: joi.string().required(),
          withdrawalDetails: joi.string().required()
        }),
        failAction: async (request, h, err) => {
          request.logger.setBindings({ error: err })
          return h.response({ err }).code(StatusCodes.BAD_REQUEST).takeover()
        }
      },
      handler: withdrawClaimHandler
    }
  },
  {
    method: 'PUT',
    path: '/api/claims/update-by-reference',
    options: {
      description: 'Update status for a claim',
      validate: {
        payload: joi.object({
          reference: joi.string().valid().required(),
          status: joi.string().required(),
          user: joi.string().required(),
          note: joi.string()
        }),
        failAction: async (request, h, err) => {
          request.logger.error({ err })

          return h.response({ err }).code(StatusCodes.BAD_REQUEST).takeover()
        }
      },
      handler: updateClaimStatusHandler
    }
  },
  {
    method: 'PUT',
    path: '/api/claims/{reference}/data',
    options: {
      description: 'Update data items for a claim',
      validate: {
        params: joi.object({
          reference: joi.string()
        }),
        payload: joi
          .object({
            vetsName: joi.string(),
            dateOfVisit: joi.date(),
            vetRCVSNumber: joi.string().pattern(/^\d{6}[\dX]$/i),
            note: joi.string().required(),
            user: joi.string().required()
          })
          .or('vetsName', 'dateOfVisit', 'vetRCVSNumber')
          .required(),
        failAction: async (request, h, err) => {
          request.logger.setBindings({ error: err })
          return h.response({ err }).code(StatusCodes.BAD_REQUEST).takeover()
        }
      }
    },
    handler: updateClaimDataHandler
  },
  {
    method: 'GET',
    path: '/api/claims/view-withdraw-claim/{id}',
    options: {
      description: 'Get withdrawal request for a claim',
      handler: getWithdrawalRequestHandler
    }
  },
  {
    method: 'PUT',
    path: '/api/claims/process-withdrawal-claim',
    options: {
      description: 'Update status for a withdrawal request and claim',
      validate: {
        payload: joi.object({
          id: joi.string().valid().required(),
          reference: joi.string().valid().required(),
          changeDecision: joi.string().valid('APPROVED', 'REJECTED').required(),
          user: joi.string().required()
        }),
        failAction: async (request, h, err) => {
          request.logger.error({ err })

          return h.response({ err }).code(StatusCodes.BAD_REQUEST).takeover()
        }
      },
      handler: processWithdrawalClaimHandler
    }
  }
]
