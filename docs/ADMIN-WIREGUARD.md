# CoovantaOS administrative access from Ubuntu

This setup uses one dedicated WireGuard gateway and one Ubuntu laptop. After activation, a request to the private administrative site must come from the gateway's reserved public address. Vercel sees the network address. WireGuard authenticates the laptop at the gateway. Keep other people, applications and proxies off that server. The usual password, authenticator and lockout rules still apply. Cooperative staff and members keep their usual access.

## 1. Prepare your Ubuntu laptop

Use a normal terminal account. Keep all private keys and profiles on the devices where they are generated. Never paste them into chat, GitHub or Vercel.

```bash
sudo apt update
sudo apt install wireguard-tools curl openssh-client
mkdir -p -m 700 ~/.ssh
ssh-keygen -t ed25519 -f ~/.ssh/coovanta-oci -C coovanta-gateway
cat ~/.ssh/coovanta-oci.pub
```

Use a passphrase. Decline any overwrite prompt. Only the last command's **public** line belongs in Oracle.

## 2. Create a free gateway

1. Sign up for [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/). Oracle may place a temporary card verification hold. Stay on the free account. Do not upgrade or rely on trial credits. If any resource shows a charge, stop.
2. In your home region open **Compute → Instances → Create instance**. Choose Ubuntu 24.04 LTS, an **Always Free eligible** VM.Standard.E2.1.Micro, and the default boot volume within the free allowance. If capacity is unavailable, wait or use an eligible VM.Standard.A1.Flex with 1 OCPU and 1 GB RAM within your remaining free quota.
3. Use a public subnet with an internet gateway and a default IPv4 route to it. Paste your SSH public key. Use a new, dedicated instance. In the subnet security list, allow inbound TCP 22 only from your current public IPv4 with /32. Remove any broader SSH rule. Allow **UDP destination port 51820** from your laptop's networks, or 0.0.0.0/0 for roaming. Leave source ports unrestricted and allow outbound internet traffic. No public web ports are needed.
4. Under **Networking → IP management → Reserved public IPs**, reserve an IPv4 address in that region within the free allowance. In the instance's primary VNIC, edit the primary private IPv4's public IP assignment. If it has an ephemeral IP, unassign it first, then attach the reserved one. Use this address below. Keep it reserved even if the VM is reclaimed.

[Oracle free limits and idle reclamation](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [Public IP management](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/managingpublicIPs.htm)

## 3. Pair the laptop and server

Run these commands **on the laptop**, from a current checkout of this repository. Use the reserved IPv4 when prompted. Verify the SSH host fingerprint against the instance's console output before accepting it. Wait for Ubuntu's first boot to finish.

```bash
read -rp 'Reserved public IPv4: ' VPN_IP
ssh -o IdentitiesOnly=yes -i ~/.ssh/coovanta-oci "ubuntu@$VPN_IP" 'cloud-init status --wait'
bash scripts/setup-admin-wireguard.sh "$VPN_IP" ~/.ssh/coovanta-oci
```

The script needs working systemd-resolved on the laptop and passwordless sudo for the default ubuntu account on the VM. It generates the two WireGuard keys separately. Only public keys cross SSH. It enables IPv4 forwarding, adds scoped firewall and NAT rules, and starts the gateway on boot. It does not change SSH, turn on the laptop tunnel or change Vercel. If installation is interrupted, retry the same command. It refuses to overwrite a completed laptop profile.

## 4. Verify before changing production

```bash
curl -4fsS --max-time 10 https://api.ipify.org && echo
sudo wg-quick up coovanta
curl -4fsS --max-time 10 https://api.ipify.org && echo
sudo wg show coovanta latest-handshakes
sudo wg-quick down coovanta
curl -4fsS --max-time 10 https://api.ipify.org && echo
```

The middle IP must match the reserved IP, the other two must differ from it, and the handshake timestamp must be recent and nonzero. The IP check sends your public IP to ipify. With the tunnel up, check the same [address in the browser](https://api.ipify.org/). Disable any competing browser VPN or proxy. This profile routes internet traffic through the gateway while connected. IPv6 internet traffic is intentionally unavailable over this IPv4-only gateway. If the tunnel fails, disconnect it and check UDP 51820, firewall rules and the reserved IP assignment before continuing.

## 5. Activate and verify

1. Keep an independent signed-in Vercel dashboard open for recovery. Confirm the private administrative hostname goes directly to Vercel, without a shared reverse proxy. Keep the existing SUPER_ADMIN_HOST and Vercel system variables enabled.
2. Connect with `sudo wg-quick up coovanta`. In the CoovantaOS Vercel project's **Settings → Environment Variables**, add server-only `ADMIN_WIREGUARD_IPS` for Production with just the tested reserved IPv4. Apply the same protection to any Preview environment with administrative access or isolate it from production. Redeploy affected environments. Retire old unprotected deployment aliases and protect historical previews.
3. On the VPN, load the private login and complete normal MFA. Disconnect with `sudo wg-quick down coovanta`. Refresh a protected page and try the login in a fresh private window. Both must return 404. Reconnect and check login again. Confirm public registration and cooperative login still work off VPN. Previously rendered content can remain visible until refreshed. Always sign out when finished.

The app uses [Vercel's x-vercel-forwarded-for](https://vercel.com/docs/headers/request-headers) on Vercel. Once configured, missing or ambiguous source addresses and blank or malformed lists deny access. For multiple dedicated gateways use comma-separated exact addresses. Removing the variable and redeploying **disables** this network restriction. This covers CoovantaOS administrative pages and APIs. It does not restrict direct access to Supabase Auth or provider dashboards.

## Recovery

- A free VM may be reclaimed when idle. Preserve the reserved address, assign it to a replacement gateway, verify the replacement SSH fingerprint and pair again. With the VPN down, move the old laptop profile to a root-only backup outside /etc/wireguard before pairing. Never release an address while any deployment trusts it.
- If the laptop is lost, stop the gateway through Oracle immediately. Revoke its SSH access and existing administrator sessions. Rebuild or replace the gateway and pair a new device before restoring access.
- If you make a configuration mistake, correct the address in Vercel and redeploy. Keep the gate closed while recovering. A rollback to a deployment without the gate reopens network access.
