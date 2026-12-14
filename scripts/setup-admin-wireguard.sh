#!/usr/bin/env bash
# Run as your normal user on Ubuntu Desktop. Target a fresh Ubuntu OCI VM.
# Only public keys cross SSH. Never enable shell tracing around key creation.
set +x
set -euo pipefail
umask 077

if [[ $# != 2 || $EUID == 0 ]]; then
  echo "Usage (without sudo): bash scripts/setup-admin-wireguard.sh RESERVED_IPV4 SSH_KEY_FILE" >&2
  exit 1
fi
gateway=$1
ssh_key=$2
python3 - "$gateway" <<'PY'
import ipaddress, sys
ip = ipaddress.IPv4Address(sys.argv[1])
if not ip.is_global or ip.is_multicast:
    sys.exit("Use the server's reserved public IPv4 address.")
PY
[[ -f $ssh_key && -r $ssh_key ]] || { echo "Cannot read SSH identity." >&2; exit 1; }
for tool in wg wg-quick ssh sudo resolvectl; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. See docs/ADMIN-WIREGUARD.md" >&2; exit 1; }
done
resolvectl status >/dev/null
ssh_args=(-o StrictHostKeyChecking=yes -o IdentitiesOnly=yes -i "$ssh_key" "ubuntu@$gateway")
ssh "${ssh_args[@]}" 'sudo -n true'
sudo -v
conf=/etc/wireguard/coovanta.conf
if sudo test -e "$conf"; then
  echo "Existing laptop configuration found. Refusing to replace it." >&2
  exit 1
fi
# Retain the same laptop key on retries if SSH or package installation fails.
client_public=$(sudo bash -se <<'LOCAL'
set -eu
umask 077
install -d -m 700 /etc/wireguard
cd /etc/wireguard
if [[ ! -e coovanta.pending ]]; then
  tmp=$(mktemp ./coovanta.XXXXXXXX)
  wg genkey > "$tmp"
  ln "$tmp" coovanta.pending
  rm "$tmp"
fi
wg pubkey < coovanta.pending
LOCAL
)
[[ $client_public =~ ^[A-Za-z0-9+/]{43}=$ ]] || exit 1
server_public=$(ssh "${ssh_args[@]}" "sudo -n bash -s -- '$client_public'" <<'SERVER'
set +x
set -euo pipefail
umask 077
exec 3>&1 1>&2
peer=$1
[[ $peer =~ ^[A-Za-z0-9+/]{43}=$ ]] || exit 1
source /etc/os-release
[[ $ID == ubuntu ]] || { echo "This setup requires Ubuntu."; exit 1; }
install -d -m 700 /etc/wireguard
cd /etc/wireguard
conf=coovanta.conf
if [[ -e $conf ]]; then
  grep -Fxq '# CoovantaOS single-device gateway' "$conf" &&
    grep -Fxq "PublicKey = $peer" "$conf" ||
    { echo "Refusing to replace the gateway configuration."; exit 1; }
else
  if compgen -G '*.conf' >/dev/null || ip link show coovanta >/dev/null 2>&1; then
    echo "Use a fresh VM dedicated to administrative access."; exit 1
  fi
  wan=$(ip -4 route get 1.1.1.1 | awk 'NR==1{for(i=1;i<NF;i++) if($i=="dev") print $(i+1)}')
  [[ $wan =~ ^[a-zA-Z0-9_.-]+$ ]] || exit 1
  export DEBIAN_FRONTEND=noninteractive
  apt-get -o DPkg::Lock::Timeout=120 update </dev/null
  apt-get -o DPkg::Lock::Timeout=120 install -y wireguard-tools iptables </dev/null
  tmp=$(mktemp ./coovanta.XXXXXXXX)
  trap 'rm -f "$tmp"' EXIT
  secret=$(wg genkey)
  cat > "$tmp" <<EOF
# CoovantaOS single-device gateway
[Interface]
Address = 10.77.0.1/24
ListenPort = 51820
PrivateKey = $secret
EOF
  unset secret
  # Insert in reverse priority, ahead of Ubuntu cloud image reject rules.
  rules=(
    "INPUT -i $wan -p udp --dport 51820 -j ACCEPT"
    "INPUT -i %i -j DROP"
    "FORWARD -i %i -j DROP"
    "FORWARD -i %i -o $wan -s 10.77.0.2/32 -j ACCEPT"
  )
  for subnet in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 100.64.0.0/10; do
    rules+=("FORWARD -i %i -d $subnet -j DROP")
  done
  rules+=("FORWARD -i $wan -o %i -d 10.77.0.2/32 -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT")
  nat="POSTROUTING -o $wan -s 10.77.0.2/32 -j MASQUERADE"
  {
    printf 'PostUp = iptables -w 10 -I %s\n' "${rules[@]}"
    echo "PostUp = iptables -w 10 -t nat -I $nat"
    echo "PreDown = iptables -w 10 -t nat -D $nat"
    for ((i=${#rules[@]}-1; i>=0; i--)); do
      echo "PreDown = iptables -w 10 -D ${rules[i]}"
    done
  } >> "$tmp"
  cat >> "$tmp" <<EOF

[Peer]
PublicKey = $peer
AllowedIPs = 10.77.0.2/32
EOF
  ln "$tmp" "$conf"
fi
echo 'net.ipv4.ip_forward=1' > /etc/sysctl.d/99-coovanta-wireguard.conf
sysctl -p /etc/sysctl.d/99-coovanta-wireguard.conf
systemctl enable --now wg-quick@coovanta
wg show coovanta peers | grep -Fxq "$peer"
wg show coovanta public-key >&3
SERVER
)
[[ $server_public =~ ^[A-Za-z0-9+/]{43}=$ ]] || { echo "No valid server key returned." >&2; exit 1; }

sudo bash -s -- "$gateway" "$server_public" <<'LOCAL'
set -euo pipefail
umask 077
cd /etc/wireguard
tmp=$(mktemp ./coovanta.XXXXXXXX)
trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<EOF
[Interface]
Address = 10.77.0.2/32
PrivateKey = $(cat coovanta.pending)
PostUp = resolvectl dns %i 1.1.1.1 1.0.0.1
PostUp = resolvectl domain %i ~.

[Peer]
PublicKey = $2
Endpoint = $1:51820
AllowedIPs = 0.0.0.0/0, ::/0
PersistentKeepalive = 25
EOF
ln "$tmp" coovanta.conf
rm coovanta.pending
LOCAL
echo "Gateway ready. On the laptop, run sudo wg-quick up coovanta"
echo "Verify the public IPv4 is $gateway before enabling the Vercel setting."
