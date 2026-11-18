import { z } from "zod";

export const signUpSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(200),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  organization: z.string().trim().max(200).optional().or(z.literal("")),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
