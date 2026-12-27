#!/usr/bin/env bash
# Run a temporary, unprivileged loopback sshd with disposable host and client keys.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
dir=$(mktemp -d "$HOME/.magyarul-ssh-test.XXXXXXXX")
server=
tunnel=
cleanup(){ if [[ -n "$tunnel" ]]; then kill "$tunnel" 2>/dev/null || true; fi; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null || true; fi; rm -rf -- "$dir"; }
trap cleanup EXIT
ssh-keygen -q -t ed25519 -N '' -f "$dir/host"
ssh-keygen -q -t ed25519 -N '' -f "$dir/learner"
port=$(python3 -c 'import socket; s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])')
who=$(id -un)
cat >"$dir/policy" <<EOF
ListenAddress 127.0.0.1
Port $port
UsePAM no
StrictModes yes
AllowUsers $who
PasswordAuthentication no
HostKey $dir/host
PidFile $dir/pid
AuthorizedKeysFile $dir/learner.pub
EOF
sed "s/^Match User magyarul-tunnel$/Match User $who/" access/magyarul-sshd.conf >> "$dir/policy"
/usr/sbin/sshd -t -f "$dir/policy"
/usr/sbin/sshd -T -C user="$who",host=localhost,addr=127.0.0.1 -f "$dir/policy" > "$dir/effective"
for rule in 'permitopen 127.0.0.1:8421' 'allowtcpforwarding local' 'maxsessions 0' 'permitlisten none' 'allowstreamlocalforwarding no'; do grep -x "$rule" "$dir/effective"; done
echo "[127.0.0.1]:$port $(cat "$dir/host.pub")" > "$dir/hosts"
/usr/sbin/sshd -D -e -f "$dir/policy" > "$dir/sshd.log" 2>&1 &
server=$!
sleep .3
client=(ssh -F /dev/null -p "$port" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$dir/hosts" -o ConnectTimeout=3 -i "$dir/learner")
deny(){
 if timeout 5 "${client[@]}" "$@" >"$dir/out" 2>&1; then echo 'Unexpected success';exit 1;fi
 if ! grep -Eq 'administratively prohibited|channel .*failed|remote port forwarding failed|open failed|session request failed|request failed|stdio forwarding failed' "$dir/out"; then cat "$dir/out" "$dir/sshd.log";exit 1;fi
}
deny 127.0.0.1 true
deny -s 127.0.0.1 sftp
deny -W 127.0.0.1:8422 127.0.0.1
deny -o ExitOnForwardFailure=yes -NT -R 0:127.0.0.1:8421 127.0.0.1
echo 'Shell, SFTP, reverse and model forwarding denied'
if curl --noproxy '*' -fsS 'http://127.0.0.1:8421/health' | grep -q '"lessons":"ready"'; then
 for attempt in 1 2; do
    localport=$(python3 -c 'import socket; s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])')
    "${client[@]}" -o ExitOnForwardFailure=yes -NT -L "127.0.0.1:$localport:127.0.0.1:8421" 127.0.0.1 &
    tunnel=$!
    sleep .5
    kill -0 "$tunnel"
    curl --noproxy '*' -fsS --max-time 5 --connect-to "127.0.0.1:8421:127.0.0.1:$localport" \
        'http://127.0.0.1:8421/health' | grep '"lessons":"ready"'
    code=$(curl --noproxy '*' -sS -o /dev/null -w '%{http_code}' --max-time 5 \
        --connect-to "127.0.0.1:8421:127.0.0.1:$localport" 'http://127.0.0.1:8421/api/v1/profiles')
    [[ "$code" == 401 ]]
    kill "$tunnel"; wait "$tunnel" || true
    tunnel=
 done
 echo 'Web app forward, reconnect and unauthenticated rejection verified'
else
 echo 'Start Magyarul on loopback port 8421 to exercise successful forwarding' >&2
 exit 1
fi
mv "$dir/learner.pub" "$dir/revoked"
if "${client[@]}" -W 127.0.0.1:8421 127.0.0.1 </dev/null > "$dir/revoke" 2>&1;then exit 1;fi
grep -q 'Permission denied' "$dir/revoke"
echo 'New access after key removal denied'
