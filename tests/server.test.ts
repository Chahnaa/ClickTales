import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.CLICKTALES_DB = ':memory:'
process.env.SMTP_USER = ''
process.env.SMTP_PASS = ''

let base = ''
let close = () => {}
let lastCode = ''

before(async () => {
  const { default: app } = await import('../server/sendOtp')
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => server.close()
  console.log = (message: string) => { lastCode = /: (\d{6})$/.exec(message)?.[1] ?? lastCode }
})
after(() => close())

const post = (path: string, body: object) =>
  fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('a login code works once', async () => {
  const sent = await post('/send-otp', { email: 'a@example.com' })
  assert.deepEqual(await sent.json(), { success: true }) // the code itself is never returned
  assert.equal((await post('/verify-otp', { email: 'A@example.com', code: lastCode })).status, 200)
  assert.equal((await post('/verify-otp', { email: 'a@example.com', code: lastCode })).status, 400)
})

test('the browser cannot choose the code', async () => {
  await post('/send-otp', { email: 'b@example.com', otpCode: '11111' })
  assert.equal((await post('/verify-otp', { email: 'b@example.com', code: '11111' })).status, 400)
})

test('five wrong guesses cancel the code', async () => {
  await post('/send-otp', { email: 'c@example.com' })
  for (let i = 0; i < 5; i++) await post('/verify-otp', { email: 'c@example.com', code: '000000' })
  assert.equal((await post('/verify-otp', { email: 'c@example.com', code: lastCode })).status, 400)
})

test('expired codes are rejected', async () => {
  const { storeOTP, verifyOTP } = await import('../server/db')
  storeOTP('d@example.com', '222222', -1)
  assert.equal(verifyOTP('d@example.com', '222222'), false)
})

test('invalid email addresses are rejected', async () => {
  assert.equal((await post('/send-otp', { email: 'nope' })).status, 400)
})
