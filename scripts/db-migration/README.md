# Database migration

Script to migrate withdrawal request mongodb collection directily in mongosh
It doesn't alter the initial collection

- old collection: [withdrawalrequests] */
- new collection: [changerequests] */

## Create collection

```
db.createCollection('changerequests')
```

## Migrate data

```
db['withdrawalrequests'].aggregate([
  {
    $project: {
      _id: 1,
      claimReference: 1,
      agreementReference: 1,
      sbi: 1,
      typeOfChange: 'Claim withdrawn',
      oldValue: '',
      newValue: '',
      status: 'Pending changes',
      reasonForChange: '$reasonForWithdrawal',
      issueDiscovery: 1,
      changeDetails: '$withdrawalDetails',
      createdAt: 1,
      createdBy: 1
    }
  },
  { $merge: { into: 'changerequests', on: '_id', whenMatched: 'keepExisting' } }
])
```
