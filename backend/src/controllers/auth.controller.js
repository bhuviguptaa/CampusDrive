import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { supabase } from '../config/supabase.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { loginSchema, signupSchema, validate } from '../utils/validation.js';

const signToken = (user) => jwt.sign(
  { sub: user.id, email: user.email },
  env.jwtSecret,
  { expiresIn: env.jwtExpiresIn },
);

const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email });

export const signup = asyncHandler(async (req, res) => {
  const check = validate(signupSchema, req.body);
  if (!check.ok) throw ApiError.badRequest('Please check the form', check.details);

  const { name, email, password } = check.data;
  const normalizedEmail = email.toLowerCase();

  const { data: existing } = await supabase
    .from('users')
    .select('id')
    .eq('email', normalizedEmail)
    .maybeSingle();
  if (existing) throw ApiError.conflict('An account with that email already exists');

  const passwordHash = await bcrypt.hash(password, 10);
  const { data: user, error } = await supabase
    .from('users')
    .insert({ name, email: normalizedEmail, password_hash: passwordHash })
    .select('id,name,email')
    .single();

  if (error) throw error;

  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

export const login = asyncHandler(async (req, res) => {
  const check = validate(loginSchema, req.body);
  if (!check.ok) throw ApiError.badRequest('Please check the form', check.details);

  const email = check.data.email.toLowerCase();
  const { data: user, error } = await supabase
    .from('users')
    .select('id,name,email,password_hash')
    .eq('email', email)
    .maybeSingle();

  if (error) throw error;
  if (!user) throw ApiError.unauthorized('Incorrect email or password');

  const matches = await bcrypt.compare(check.data.password, user.password_hash);
  if (!matches) throw ApiError.unauthorized('Incorrect email or password');

  res.json({ token: signToken(user), user: publicUser(user) });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: req.user });
});
