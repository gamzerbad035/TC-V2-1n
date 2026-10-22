export function publicMember<T extends Record<string, unknown>>(member: T) {
  const {
    password_hash,
    temporary_password,
    password_reset_token,
    password_reset_expires,
    auth_version,
    ...profile
  } = member
  return profile
}
