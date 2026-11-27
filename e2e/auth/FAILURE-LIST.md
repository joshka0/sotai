# Sign-in failure list (slice 1: Better Auth)

This list defines what the sign-in slice must do and must refuse. The E2E
suite is written from it by an agent that does not implement the slice.
Each item names the observable outcome. Decisions from the operator,
2026-10-19:

- Email-and-password accounts come only from an invitation.
- Users of the configured Entra tenant get an account on their first SSO
  sign-in. The account belongs to the group `everyone` and has no other
  grant.
- `SOTAI_BOOTSTRAP_ADMIN_EMAIL` names one address that may sign up once
  without an invitation. That account becomes an instance admin.
- Personal access tokens and MCP OAuth stay. Google sign-in and GitHub
  connect are removed.
- No automatic account linking: an Entra sign-in whose email belongs to an
  existing email-and-password account is refused with a clear error.
  (Parked for operator review; this is the conservative default.)

## Accounts

1. Sign-up with email and password and no invitation is refused. No user
   row exists afterwards.
2. With `SOTAI_BOOTSTRAP_ADMIN_EMAIL` set, that address can sign up without
   an invitation exactly once. The account is an instance admin. A second
   sign-up with that address is refused. Any other address without an
   invitation is refused.
3. With `SOTAI_BOOTSTRAP_ADMIN_EMAIL` unset, nobody can sign up without an
   invitation, also when the instance has no users.
4. An invitation can be used only by the email it names, only before it
   expires, only while it is not revoked, and only once.
5. An invitation can be created only by an instance admin. (Who may invite
   into a space comes later, with the authorization slice.)

## Sign-in and sessions

6. A wrong password and an unknown email give the same status and the same
   body.
7. After repeated failed sign-ins from one address, further attempts are
   refused for a while (rate limit), also with the right password.
8. A successful sign-in sets a session cookie that is `HttpOnly`,
   `SameSite=Lax`, and `Secure` when `PUBLIC_URL` is https. With that
   cookie, a protected API call succeeds.
9. After sign-out, the same cookie no longer works on any protected route.
10. A request to a protected route with no session, or with a made-up or
    expired session token, is refused with 401.
11. A state-changing request with a cookie and an `Origin` that is not
    `PUBLIC_URL` is refused.

## Disabled users

12. When an instance admin disables a user, that user's next request with an
    existing session is refused, sign-in is refused, and that user's access
    tokens are refused.
13. The last active instance admin cannot be disabled or demoted.

## Entra SSO (tested against a local mock OIDC issuer)

14. A user of the configured tenant signs in through SSO and gets an account
    on the first sign-in. The account is not an instance admin.
15. A user of another tenant is refused, and no account is created.
16. An ID token with a wrong signature, wrong issuer, wrong audience, wrong
    nonce, or past expiry is refused.
17. An SSO sign-in whose email belongs to an existing email-and-password
    account is refused, and the existing account is unchanged.
18. A disabled user cannot sign in through SSO either.

## Personal access tokens

19. A signed-in user can create a token, see it once, list it without its
    secret, and revoke it.
20. A token works as `Authorization: Bearer <token>` on the REST API.
21. A revoked token, a made-up token, or a token of a disabled user is
    refused with 401.
22. A token cannot create, list or revoke tokens, change the account, or
    call instance-admin routes.
23. A session cookie and a token sent together do not combine their rights.

## MCP OAuth

24. `/.well-known/oauth-protected-resource` and
    `/.well-known/oauth-authorization-server` describe `/mcp` and the
    authorization server.
25. A client registers (dynamic registration or a client ID metadata
    document) and completes the authorization code flow with PKCE S256.
    Without PKCE, or with `plain`, the flow is refused.
26. The consent step needs a signed-in browser session. A token cannot
    approve consent.
27. The access token works on `/mcp` and is refused on the REST API.
28. A refresh token can be used once. Reusing an old refresh token is
    refused and revokes that grant.
29. After the user revokes the connection, its tokens are refused.
30. `/mcp` refuses a session cookie without a token.

## Live connections

31. The collaboration websocket and the notification socket refuse a
    connection without a valid session.
32. After sign-out or after the user is disabled, that user's open sockets
    are closed.

## Removed features

33. `/api/auth/setup`, `/api/auth/google/*` and `/api/auth/github-connect/*`
    answer 404.

## Evidence

The suite runs against a real server (built image or `npm run dev`) with
PostgreSQL, Redis and a mock OIDC issuer in containers. One command runs it
and writes a report (pass/fail per item number) plus the server log.
