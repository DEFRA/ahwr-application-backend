import { claimType, TYPE_OF_LIVESTOCK } from 'ffc-ahwr-common-library'

export const MULTIPLE_HERDS_RELEASE_DATE = new Date('2025-06-26T00:00:00')
export const PIGS_AND_PAYMENTS_RELEASE_DATE = new Date('2026-01-22T00:00:00')

export const testResults = {
  positive: 'positive',
  negative: 'negative'
}

export const speciesNumbers = {
  yes: 'yes',
  no: 'no'
}

export const isOnlyHerdOnSbi = {
  yes: 'yes',
  no: 'no'
}

export const biosecurity = {
  yes: 'yes',
  no: 'no'
}

export const biosecurityUsefulness = {
  veryUseful: 'very-useful',
  somewhatUseful: 'somewhat-useful',
  notVeryUsefu: 'not-very-useful',
  notUseful: 'not-useful',
  notSure: 'not-sure'
}

export const changesInBiosecurity = {
  infraAndControl: 'infra-and-control',
  peopleAndHygiene: 'people-and-hygiene',
  movementAndManagement: 'movement-and-management',
  birdHandling: 'bird-handling',
  cleaning: 'cleaning',
  noRecommendation: 'no-recommendation'
}

export const costOfChanges = {
  between0And1500: '0-1500',
  between1500And3000: '1500-3000',
  between3000And4500: '3000-4500',
  over4500: 'over-4500',
  notSure: 'not-sure',
  noIntention: 'no-intention'
}

export const biosecurityImprovements = {
  yes: 'yes',
  no: 'no'
}

export const piHunt = {
  yes: 'yes',
  no: 'no'
}

export const piHuntRecommended = {
  yes: 'yes',
  no: 'no'
}

export const piHuntAllAnimals = {
  yes: 'yes',
  no: 'no'
}

export const minimumNumberOfOralFluidSamples = 5
export const requiredNumberOfBloodSamples = 30

export const minimumNumberOfAnimalsTested = {
  [TYPE_OF_LIVESTOCK.BEEF]: {
    [claimType.review]: 5,
    [claimType.endemics]: 11
  },
  [TYPE_OF_LIVESTOCK.DAIRY]: {
    [claimType.review]: 5,
    [claimType.endemics]: 1
  },
  [TYPE_OF_LIVESTOCK.PIGS]: {
    [claimType.review]: 30,
    [claimType.endemics]: 30
  },
  [TYPE_OF_LIVESTOCK.SHEEP]: {
    [claimType.review]: 1,
    [claimType.endemics]: 1
  }
}

export const CHANGELOG_TYPES = {
  TEST_RESULT: {
    value: 'TEST_RESULT',
    text: 'Test result'
  },

  URN_CHANGED: {
    value: 'URN_CHANGED',
    text: 'URN changed'
  },
  SAMPLE_DATE: {
    value: 'SAMPLE_DATE',
    text: 'Sample date'
  },
  DATE_OF_VISIT_CHANGED: {
    value: 'DATE_OF_VISIT_CHANGED',
    text: 'Date of visit changed'
  },
  HERD_CPH: {
    value: 'HERD_CPH',
    text: 'Herd CPH'
  },
  VET_NAME: {
    value: 'VET_NAME',
    text: 'Vet name'
  },
  VET_RCVS_NUMBER: {
    value: 'VET_RCVS_NUMBER',
    text: 'Vet rcvs number'
  },
  CLAIM_WITHDRAWN: {
    value: 'CLAIM_WITHDRAWN',
    text: 'Claim withdrawn'
  }
}

export const CHANGELOG_STATUS = {
  APPROVED: {
    value: 'APPROVED',
    text: 'Approved changes'
  },
  PENDING: {
    value: 'PENDING',
    text: 'Pending changes'
  },
  REJECTED: {
    value: 'REJECTED',
    text: 'Rejected changes'
  }
}

export const CHANGELOG_DB_FIELDS = {
  CLAIM_REFERENCE: 'claimReference',
  CLAIM_TYPE: 'claimType',
  AGREEMENT_REFERENCE: 'agreementReference',
  AGREEMENT_TYPE: 'agreementType',
  SBI: 'sbi',
  CREATED_AT: 'createdAt',
  CREATED_BY: 'createdBy',
  UPDATED_AT: 'updatedAt',
  UPDATED_BY: 'updatedBy',
  REASON_FOR_CHANGE: 'reasonForChange',
  CHANGE_DETAILS: 'changeDetails',
  ISSUE_DISCOVERY: 'issueDiscovery',
  TYPE_OF_CHANGE: 'typeOfChange',
  STATUS: 'status',
  OLD_VALUE: 'oldValue',
  NEW_VALUE: 'newValue'
}

export const APPLICATION_COLLECTION = 'applications'
export const OW_APPLICATION_COLLECTION = 'owapplications'
export const CLAIMS_COLLECTION = 'claims'
export const HERDS_COLLECTION = 'herds'
export const WITHDRAWAL_REQUESTS_COLLECTION = 'withdrawalrequests'
export const CHANGE_REQUESTS_COLLECTION = 'changerequests'

export const WITHDRAWAL_FLAG_NOTE = 'Flag added due to withdrawn claim'
