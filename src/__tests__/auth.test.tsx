import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'
import { MemoryRouter } from 'react-router-dom'
import Login from '../pages/Login'

const mockLogin = jest.fn()
const mockSendSignupOTP = jest.fn()
const mockSendOtp = jest.fn()
const mockVerifyLoginOtp = jest.fn()

jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    login: mockLogin,
    sendSignupOTP: mockSendSignupOTP,
    sendOtp: mockSendOtp,
    verifyLoginOtp: mockVerifyLoginOtp
  })
}))

const type = (placeholder: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } })
const submit = () => fireEvent.submit(document.querySelector('form')!)

beforeEach(() => {
  jest.clearAllMocks()
  render(<MemoryRouter><Login /></MemoryRouter>)
})

test('signs in with email and password', async () => {
  mockLogin.mockResolvedValue(true)
  type('Email Address', 'test@example.com')
  type('Password', 'secret-pass')
  submit()
  await waitFor(() => expect(mockLogin).toHaveBeenCalledWith('test@example.com', 'secret-pass'))
})

test('shows an error when the password is wrong', async () => {
  mockLogin.mockResolvedValue(false)
  type('Email Address', 'test@example.com')
  type('Password', 'wrong')
  submit()
  expect(await screen.findByText('Invalid email or password')).toBeInTheDocument()
})

test('sign up rejects passwords that do not match', async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Register' }))
  await screen.findByPlaceholderText('Full Name')
  type('Full Name', 'Test User')
  type('Email Address', 'test@example.com')
  type('Password', 'long-enough-1')
  type('Confirm Password', 'long-enough-2')
  submit()
  expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
  expect(mockSendSignupOTP).not.toHaveBeenCalled()
})
