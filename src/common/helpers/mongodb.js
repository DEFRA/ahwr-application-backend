import { MongoClient } from 'mongodb'
import { LockManager } from 'mongo-locks'
import { createApplicationIndexes } from '../../repositories/application-repository.js'
import { createClaimIndexes } from '../../repositories/claim-repository.js'
import {
  createWithdrawalRequestIndexes,
  createChangeRequestsIndexes
} from '../../repositories/withdrawal-request-repository.js'
import os from 'node:os'

export const mongoDb = {
  plugin: {
    name: 'mongodb',
    version: '1.0.0',
    register: async function (server, options) {
      server.logger.info('Setting up MongoDb')

      const client = await MongoClient.connect(options.mongoUrl, {
        ...options.mongoOptions,
        runtimeAdapters: {
          os
        }
      })

      const databaseName = options.databaseName
      const db = client.db(databaseName)
      const locker = new LockManager(db.collection('mongo-locks'))
      await locker.ready

      await createIndexes(db)

      server.logger.info(`MongoDb connected to ${databaseName}`)

      server.decorate('server', 'mongoClient', client)
      server.decorate('server', 'db', db)
      server.decorate('server', 'locker', locker)
      server.decorate('request', 'db', () => db, { apply: true })
      server.decorate('request', 'locker', () => locker, { apply: true })

      server.events.on('stop', async () => {
        server.logger.info('Closing Mongo client')
        try {
          await client.close(true)
        } catch (e) {
          server.logger.error(e, 'failed to close mongo client')
        }
      })
    }
  }
}

async function createIndexes(db) {
  await db.collection('mongo-locks').createIndex({ id: 1 })

  await createApplicationIndexes(db)
  await createClaimIndexes(db)
  await createWithdrawalRequestIndexes(db)
  await createChangeRequestsIndexes(db)
}
