#!/bin/bash
set -euo pipefail

cd /home/runner
: "${RUNNER_REPOSITORY_URL:?Set RUNNER_REPOSITORY_URL.}"
: "${RUNNER_NAME:?Set RUNNER_NAME.}"
: "${RUNNER_LABELS:?Set RUNNER_LABELS.}"

if [[ ! -f .runner ]]; then
  token_file=/run/runner-secrets/registration-token
  echo "Waiting for a GitHub runner registration token in the dedicated secrets directory."
  registration_token=''
  while [[ -z "$registration_token" ]]; do
    if [[ -s "$token_file" ]]; then
      registration_token="$(tr -d '\r\n' < "$token_file")"
    fi
    if [[ -z "$registration_token" ]]; then
      sleep 5
    fi
  done

  if [[ ! "$registration_token" =~ ^[A-Za-z0-9_-]+$ ]]; then
    echo "Invalid registration-token file: save only the token, not the config command." >&2
    exit 1
  fi
  ./config.sh --unattended \
    --url "$RUNNER_REPOSITORY_URL" \
    --token "$registration_token" \
    --name "$RUNNER_NAME" \
    --labels "$RUNNER_LABELS" \
    --work _work
  unset registration_token
  echo "Runner registered. Delete the registration-token file from the host."
fi

exec ./run.sh
