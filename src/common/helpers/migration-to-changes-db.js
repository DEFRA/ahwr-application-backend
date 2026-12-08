import {
  CHANGELOG_DB_FIELDS,
  WITHDRAWAL_REQUESTS_COLLECTION,
  CHANGES_COLLECTION
} from '../../constants/index'

export const runMigrationToNewChangeLogDb = async (db) => {
  await db[WITHDRAWAL_REQUESTS_COLLECTION].aggregate([
    {
      $project: {
        _id: 1,
        [CHANGELOG_DB_FIELDS.CLAIM_REFERENCE]: 1,
        [CHANGELOG_DB_FIELDS.AGREEMENT_REFERENCE]: 1,
        [CHANGELOG_DB_FIELDS.SBI]: 1,
        [CHANGELOG_DB_FIELDS.TYPE_OF_CHANGE]: 'claim withdrawal',
        [CHANGELOG_DB_FIELDS.OLD_VALUE]: '',
        [CHANGELOG_DB_FIELDS.NEW_VALUE]: '',
        [CHANGELOG_DB_FIELDS.STATUS]: 'pending',
        [CHANGELOG_DB_FIELDS.REASON_FOR_CHANGE]: '$reasonForWithdrawal',
        [CHANGELOG_DB_FIELDS.ISSUE_DISCOVERY]: 1,
        [CHANGELOG_DB_FIELDS.CHANGE_DETAILS]: '$withdrawalDetails',
        [CHANGELOG_DB_FIELDS.CREATED_AT]: 1,
        [CHANGELOG_DB_FIELDS.CREATED_BY]: 1
      }
    },
    { $merge: { into: CHANGES_COLLECTION, on: '_id', whenMatched: 'keepExisting' } }
  ])
}
