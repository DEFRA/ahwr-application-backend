import joi from 'joi'
import { changeLogsSearchPayloadSchema } from '../schema/search-payload.schema.js'
import { StatusCodes } from 'http-status-codes'
import { searchChangeLogs } from '../../../repositories/changelogs/changelogs-search-repository.js'

export const changeLogsHandlers = [
  {
    method: 'POST',
    path: '/api/changelogs/search',
    options: {
      description: 'Search for changes based on search criteria',
      validate: {
        payload: joi.object(changeLogsSearchPayloadSchema),
        failAction: async (request, h, err) => {
          request.logger.setBindings({ error: err })
          return h.response({ err }).code(StatusCodes.BAD_REQUEST).takeover()
        }
      },
      handler: async (request, h) => {
        const { changeType, changeStatus, offset, limit, sort, agreementType } = request.payload
        const { total, changelogs } = await searchChangeLogs(
          request.db,
          { changeType, changeStatus, agreementType },
          offset,
          limit,
          sort
        )
        return h.response({ total, changelogs }).code(StatusCodes.OK)
      }
    }
  }
]
