import { CHANGE_REQUESTS_COLLECTION } from '../../constants/index.js'

const evalSortField = (sort) => {
  const direction = sort?.direction?.toUpperCase() === 'DESC' ? -1 : 1
  const field = sort?.field?.toLowerCase()

  if (!field) {
    return { createdAt: direction }
  }

  const orderBySortField = {
    status: { status: direction },
    'claim date': { createdAt: direction },
    sbi: { 'application.organisation.sbi': direction },
    'claim number': { reference: direction },
    'type of visit': { type: direction },
    species: { 'data.typeOfLivestock': direction }
  }

  return orderBySortField[field] || { createdAt: direction }
}

const getDefaultSort = () => ({ field: 'createdAt', direction: 'DESC' })

export const searchChangeLogs = async (db, criteria, offset, limit, sort = getDefaultSort()) => {
  const { changeType, changeStatus, agreementType } = criteria

  const query = {}

  if (changeType !== 'ALL') {
    query.typeOfChange = changeType
  }
  if (changeStatus !== 'ALL') {
    query.status = changeStatus
  }
  if (agreementType !== 'ALL') {
    query.agreementType = agreementType
  }

  const pipeline = [
    { $match: query },
    {
      $facet: {
        data: [{ $sort: evalSortField(sort) }, { $skip: offset }, { $limit: limit }],
        total: [{ $count: 'total' }]
      }
    }
  ]

  const result = await db.collection(CHANGE_REQUESTS_COLLECTION).aggregate(pipeline).toArray()

  return {
    changelogs: result[0].data,
    total: result[0].total[0]?.total || 0
  }
}
