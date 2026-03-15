// lib/validation.ts
// Shared validation rules for forms

export const validationRules = {
  name: {
    required: "Name is required",
    minLength: { value: 2, message: "Name must be at least 2 characters" },
    maxLength: { value: 50, message: "Name must be under 50 characters" },
  },
  email: {
    required: "Email is required",
    pattern: {
      value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
      message: "Invalid email address",
    },
  },
  password: {
    required: "Password is required",
    minLength: { value: 8, message: "At least 8 characters" },
    validate: {
      hasUpperCase: (v: string) =>
        /[A-Z]/.test(v) || "Must contain an uppercase letter",
      hasLowerCase: (v: string) =>
        /[a-z]/.test(v) || "Must contain a lowercase letter",
      hasNumber: (v: string) => /[0-9]/.test(v) || "Must contain a number",
      hasSpecial: (v: string) =>
        /[!@#$%^&*(),.?":{}|<>]/.test(v) || "Must contain a special character",
    },
  },
  otp: {
    required: "OTP is required",
    pattern: {
      value: /^\d{6}$/,
      message: "OTP must be exactly 6 digits",
    },
  },
};
