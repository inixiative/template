# Discover the API with your own credential

Start with the API origin for your environment, `API_URL`. A browser sign-in gives the app a user
JWT. For a script, use an issued API token with only the permissions you need. A token may have
less access than its owner. Keep the credential in your secret store and supply it as `API_TOKEN`.

For an account with email and password sign-in, `POST /api/auth/sign-in/email` accepts JSON with
`email` and `password`. Complete any verification or second-factor challenge before using the
returned `token`. The [authentication guide](AUTH.md) covers sign-in, OAuth and token expiry.

## Find a route and see what you can read

This example uses curl and jq. Set `API_URL` to a trusted API origin without a trailing slash.

```sh
curl -fsS "$API_URL/api/v1/identify" -H "Authorization: Bearer $API_TOKEN" |
  jq '.data | {model, id: .record.id}'
```

Check the actor before proceeding. A user-owned token identifies as a Token. Its user is the
owner, and the API applies the token's limits.

Search the OpenAPI document for read operations. For example, look for project collections.

```sh
curl -fsS "$API_URL/openapi/docs" |
  jq -r '.paths | to_entries[] | select(.value.get.operationId) |
    select(.key | endswith("/projects")) | [.value.get.operationId, .key] | @tsv'
```

The document lists routes for the whole API. It cannot tell you whether your credential can
read a particular project. To list projects available to the current actor, call
`meReadManyProjects` with that same credential.

```sh
curl -fsS "$API_URL/api/v1/me/projects" -H "Authorization: Bearer $API_TOKEN" |
  jq '{projectIds: [.data[].id], pagination}'
```

This route applies the actor's permissions to the database query. An empty page can be a valid
result. Inspect pagination before treating one page as the full list. A successful read grants
no additional authority to edit, delete or delegate. Use the response schema and the fields
actually returned. A lens can narrow the data visible on an admitted record.
