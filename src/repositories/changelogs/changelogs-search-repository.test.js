import { searchChangeLogs } from './changelogs-search-repository.js'
import { CHANGE_REQUESTS_COLLECTION } from '../../constants/index.js'

describe('changelogs-search-repository', () => {
  describe('searchChangeLogs', () => {
    const mockToArray = jest.fn()
    const mockAggregate = jest.fn(() => ({ toArray: mockToArray }))
    const mockCollection = jest.fn(() => ({ aggregate: mockAggregate }))
    const mockDb = { collection: mockCollection }

    beforeEach(() => {
      jest.clearAllMocks()
    })

    describe('with all criteria set to ALL', () => {
      it('should return changelogs with default sort when criteria are ALL', async () => {
        const mockResult = [
          {
            data: [
              { _id: 1, reference: 'CHG-001', status: 'APPROVED' },
              { _id: 2, reference: 'CHG-002', status: 'PENDING' }
            ],
            total: [{ total: 2 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        const result = await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10
        )

        expect(mockCollection).toHaveBeenCalledWith(CHANGE_REQUESTS_COLLECTION)
        expect(mockAggregate).toHaveBeenCalledWith([
          { $match: {} },
          {
            $facet: {
              data: [{ $sort: { createdAt: -1 } }, { $skip: 0 }, { $limit: 10 }],
              total: [{ $count: 'total' }]
            }
          }
        ])
        expect(result).toEqual({
          changelogs: mockResult[0].data,
          total: 2
        })
      })
    })

    describe('with changeType filter', () => {
      it('should include typeOfChange in query when changeType is not ALL', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001', typeOfChange: 'REHOMING' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'REHOMING', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            { $match: { typeOfChange: 'REHOMING' } }
          ])
        )
      })
    })

    describe('with changeStatus filter', () => {
      it('should include status in query when changeStatus is not ALL', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001', status: 'APPROVED' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'APPROVED', agreementType: 'ALL' },
          0,
          10
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            { $match: { status: 'APPROVED' } }
          ])
        )
      })
    })

    describe('with agreementType filter', () => {
      it('should include agreementType in query when agreementType is not ALL', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001', agreementType: 'IAHW' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'IAHW' },
          0,
          10
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            { $match: { agreementType: 'IAHW' } }
          ])
        )
      })
    })

    describe('with multiple filters combined', () => {
      it('should include all filters in query when multiple criteria are set', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'REHOMING', changeStatus: 'APPROVED', agreementType: 'IAHW' },
          0,
          10
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $match: {
                typeOfChange: 'REHOMING',
                status: 'APPROVED',
                agreementType: 'IAHW'
              }
            }
          ])
        )
      })
    })

    describe('with sorting', () => {
      it('should sort by status in ascending order when sort field is status', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, status: 'APPROVED' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'status', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { status: 1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should sort by status in descending order', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, status: 'APPROVED' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'status', direction: 'DESC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { status: -1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should sort by claim date using createdAt field', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, createdAt: '2024-01-01' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'claim date', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { createdAt: 1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should sort by sbi using nested application.organisation.sbi field', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, application: { organisation: { sbi: '123456789' } } }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'sbi', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [
                  { $sort: { 'application.organisation.sbi': 1 } },
                  { $skip: 0 },
                  { $limit: 10 }
                ],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should sort by claim number using reference field', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'claim number', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { reference: 1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should sort by type of visit using type field', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, type: 'INITIAL' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'type of visit', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { type: 1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should sort by species using nested data.typeOfLivestock field', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, data: { typeOfLivestock: 'beef' } }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'species', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [
                  { $sort: { 'data.typeOfLivestock': 1 } },
                  { $skip: 0 },
                  { $limit: 10 }
                ],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should use createdAt DESC as default when sort field is not recognized', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, createdAt: '2024-01-01' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'unknown-field', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { createdAt: 1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should handle case-insensitive direction (lowercase)', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, status: 'APPROVED' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'status', direction: 'desc' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { status: -1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should handle case-insensitive field (uppercase)', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, status: 'APPROVED' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'STATUS', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { status: 1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should default to ascending order when direction is not DESC', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, status: 'APPROVED' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'status', direction: 'ASC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { status: 1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })
    })

    describe('with pagination', () => {
      it('should apply correct offset and limit', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 100 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          20,
          15
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { createdAt: -1 } }, { $skip: 20 }, { $limit: 15 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should handle zero offset', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 50 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          25
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { createdAt: -1 } }, { $skip: 0 }, { $limit: 25 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })
    })

    describe('with result handling', () => {
      it('should return empty changelogs when no data matches', async () => {
        const mockResult = [
          {
            data: [],
            total: []
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        const result = await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10
        )

        expect(result).toEqual({
          changelogs: [],
          total: 0
        })
      })

      it('should return correct total count when results exist', async () => {
        const mockResult = [
          {
            data: [
              { _id: 1, reference: 'CHG-001' },
              { _id: 2, reference: 'CHG-002' }
            ],
            total: [{ total: 25 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        const result = await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10
        )

        expect(result).toEqual({
          changelogs: mockResult[0].data,
          total: 25
        })
      })

      it('should return 0 total when total array is empty', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: []
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        const result = await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10
        )

        expect(result.total).toBe(0)
      })
    })

    describe('with undefined sort parameter', () => {
      it('should use default sort when sort is undefined', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          undefined
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { createdAt: -1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should use default sort when sort is not provided', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { createdAt: -1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })
    })

    describe('with null or undefined fields in sort parameter', () => {
      it('should handle null field in sort parameter', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: null, direction: 'DESC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { createdAt: -1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should handle undefined field in sort parameter', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: undefined, direction: 'DESC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { createdAt: -1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })

      it('should handle null direction in sort parameter', async () => {
        const mockResult = [
          {
            data: [{ _id: 1, reference: 'CHG-001' }],
            total: [{ total: 1 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        await searchChangeLogs(
          mockDb,
          { changeType: 'ALL', changeStatus: 'ALL', agreementType: 'ALL' },
          0,
          10,
          { field: 'status', direction: null }
        )

        expect(mockAggregate).toHaveBeenCalledWith(
          expect.arrayContaining([
            {
              $facet: {
                data: [{ $sort: { status: 1 } }, { $skip: 0 }, { $limit: 10 }],
                total: [{ $count: 'total' }]
              }
            }
          ])
        )
      })
    })

    describe('integration scenarios', () => {
      it('should handle complex scenario with all filters, custom sort, and pagination', async () => {
        const mockResult = [
          {
            data: [
              { _id: 1, reference: 'CHG-001', status: 'APPROVED', typeOfChange: 'REHOMING' }
            ],
            total: [{ total: 50 }]
          }
        ]
        mockToArray.mockResolvedValueOnce(mockResult)

        const result = await searchChangeLogs(
          mockDb,
          { changeType: 'REHOMING', changeStatus: 'APPROVED', agreementType: 'IAHW' },
          10,
          5,
          { field: 'claim date', direction: 'DESC' }
        )

        expect(mockAggregate).toHaveBeenCalledWith([
          {
            $match: {
              typeOfChange: 'REHOMING',
              status: 'APPROVED',
              agreementType: 'IAHW'
            }
          },
          {
            $facet: {
              data: [{ $sort: { createdAt: -1 } }, { $skip: 10 }, { $limit: 5 }],
              total: [{ $count: 'total' }]
            }
          }
        ])
        expect(result).toEqual({
          changelogs: mockResult[0].data,
          total: 50
        })
      })
    })
  })
})
