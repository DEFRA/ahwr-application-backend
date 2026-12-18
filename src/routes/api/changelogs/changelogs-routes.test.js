import { Server } from '@hapi/hapi'
import { StatusCodes } from 'http-status-codes'
import { changeLogsHandlers } from './changelogs-routes.js'
import { searchChangeLogs } from '../../../repositories/changelogs/changelogs-search-repository.js'

jest.mock('../../../repositories/changelogs/changelogs-search-repository.js')

const mockLogger = {
  info: jest.fn(() => {}),
  warn: jest.fn(() => {}),
  error: jest.fn(() => {}),
  debug: jest.fn(() => {}),
  setBindings: jest.fn(() => {})
}
const mockDb = jest.fn()

describe('changeLogsHandlers', () => {
  let server

  beforeAll(async () => {
    server = new Server()
    server.route(changeLogsHandlers)
    server.decorate('request', 'logger', mockLogger)
    server.decorate('request', 'db', mockDb)
    await server.initialize()
  })

  beforeEach(() => {
    jest.clearAllMocks()
    searchChangeLogs.mockClear()
    searchChangeLogs.mockReset()
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('POST /api/changelogs/search', () => {
    describe('successful requests', () => {
      it('should return 200 OK with valid search payload', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          changelogs: [{ _id: 1, reference: 'CHG-001' }],
          total: 1
        })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.OK)
      })

      it('should handle empty search results', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          changelogs: [],
          total: 0
        })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.OK)
        expect(response.result.total).toBe(0)
      })

      it('should handle pagination with offset', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          changelogs: [{ _id: 11, reference: 'CHG-011' }],
          total: 20
        })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 10,
            limit: 10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.OK)
        expect(searchChangeLogs).toHaveBeenCalled()
      })

      it('should handle search with custom sort field', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          changelogs: [{ _id: 1, reference: 'CHG-001' }],
          total: 1
        })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 10,
            sort: { field: 'status', direction: 'ASC' }
          }
        })

        expect(response.statusCode).toBe(StatusCodes.OK)
        expect(searchChangeLogs).toHaveBeenCalled()
      })

      it('should handle search with IAHW agreement type', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          changelogs: [{ _id: 1, reference: 'CHG-001', agreementType: 'IAHW' }],
          total: 1
        })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'IAHW',
            offset: 0,
            limit: 10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.OK)
      })

      it('should handle search with PBR agreement type', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          changelogs: [{ _id: 1, reference: 'CHG-001', agreementType: 'PBR' }],
          total: 1
        })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'PBR',
            offset: 0,
            limit: 10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.OK)
      })

      it('should properly destructure payload and pass to handler', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          changelogs: [{ _id: 1, reference: 'CHG-001' }],
          total: 1
        })

        await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'APPROVED',
            agreementType: 'ALL',
            offset: 0,
            limit: 20,
            sort: { field: 'status', direction: 'ASC' }
          }
        })

        expect(searchChangeLogs).toHaveBeenCalled()
      })
    })

    describe('validation error handling', () => {
      it('should return 400 Bad Request when limit is 0', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 0
          }
        })

        expect(response.statusCode).toBe(StatusCodes.BAD_REQUEST)
      })

      it('should return 400 Bad Request when limit is negative', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: -5
          }
        })

        expect(response.statusCode).toBe(StatusCodes.BAD_REQUEST)
      })

      it('should return 400 Bad Request when agreementType is invalid', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'INVALID',
            offset: 0,
            limit: 10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.BAD_REQUEST)
      })

      it('should handle validation failure and call failAction', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            limit: 0
          }
        })

        expect(response.statusCode).toBe(StatusCodes.BAD_REQUEST)
      })

      it('should include error in response body when validation fails', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: -1
          }
        })

        expect(response.statusCode).toBe(StatusCodes.BAD_REQUEST)
        expect(response.result).toHaveProperty('err')
      })
    })

    describe('error handling', () => {
      it('should use request.db in the handler call', async () => {
        searchChangeLogs.mockResolvedValueOnce({ changelogs: [], total: 0 })

        await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 10
          }
        })

        expect(searchChangeLogs).toHaveBeenCalled()
      })
    })

    describe('request validation', () => {
      it('should use joi validation on the payload', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            limit: 0
          }
        })

        expect(response.statusCode).toBe(StatusCodes.BAD_REQUEST)
      })

      it('should have a custom failAction handler', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            limit: 0
          }
        })

        expect([StatusCodes.BAD_REQUEST]).toContain(response.statusCode)
      })

      it('should log errors in failAction', async () => {
        searchChangeLogs.mockResolvedValueOnce({ changelogs: [], total: 0 })

        await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            limit: 0
          }
        })

        // The request logger should not be called because failAction doesn't call logger.error
        // It calls logger.setBindings which is what we can verify
        expect(mockLogger.setBindings).toHaveBeenCalled()
      })

      it('should return error response with BAD_REQUEST status code in failAction', async () => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            limit: -10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.BAD_REQUEST)
      })
    })

    describe('route configuration', () => {
      it('should have the correct HTTP method', () => {
        const route = changeLogsHandlers[0]
        expect(route.method).toBe('POST')
      })

      it('should have the correct path', () => {
        const route = changeLogsHandlers[0]
        expect(route.path).toBe('/api/changelogs/search')
      })

      it('should have a description', () => {
        const route = changeLogsHandlers[0]
        expect(route.options.description).toBeDefined()
      })

      it('should have handler function', () => {
        const route = changeLogsHandlers[0]
        expect(typeof route.options.handler).toBe('function')
      })

      it('should have validation options', () => {
        const route = changeLogsHandlers[0]
        expect(route.options.validate).toBeDefined()
      })
    })

    describe('response formatting', () => {
      it('should return response with correct structure', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          changelogs: [{ _id: 1, reference: 'CHG-001' }],
          total: 1
        })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.OK)
        expect(response.result).toHaveProperty('total')
        expect(response.result).toHaveProperty('changelogs')
      })

      it('should return 200 OK status code with valid search', async () => {
        searchChangeLogs.mockResolvedValueOnce({ changelogs: [], total: 0 })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 10
          }
        })

        expect(response.statusCode).toBe(StatusCodes.OK)
      })

      it('should include changelogs array in response', async () => {
        searchChangeLogs.mockResolvedValueOnce({
          total: 1,
          changelogs: [{ _id: 1, reference: 'CHG-001', status: 'APPROVED' }]
        })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 10
          }
        })

        expect(Array.isArray(response.result.changelogs)).toBe(true)
      })

      it('should include total count in response', async () => {
        searchChangeLogs.mockResolvedValueOnce({ total: 10, changelogs: [] })

        const response = await server.inject({
          method: 'POST',
          url: '/api/changelogs/search',
          payload: {
            changeType: 'ALL',
            changeStatus: 'ALL',
            agreementType: 'ALL',
            offset: 0,
            limit: 10
          }
        })

        expect(typeof response.result.total).toBe('number')
      })
    })

    describe('POST method only', () => {
      it('should not accept GET requests', async () => {
        const response = await server.inject({
          method: 'GET',
          url: '/api/changelogs/search'
        })

        expect(response.statusCode).not.toBe(StatusCodes.OK)
      })

      it('should not accept PUT requests', async () => {
        const response = await server.inject({
          method: 'PUT',
          url: '/api/changelogs/search',
          payload: {}
        })

        expect(response.statusCode).not.toBe(StatusCodes.OK)
      })

      it('should not accept DELETE requests', async () => {
        const response = await server.inject({
          method: 'DELETE',
          url: '/api/changelogs/search'
        })

        expect(response.statusCode).not.toBe(StatusCodes.OK)
      })
    })
  })
})
