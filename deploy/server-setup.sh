#!/usr/bin/env bash
# Prepara um VPS Ubuntu 24.04 NOVO para rodar o Compose deste projeto. Rode como root, uma única vez:
#   sudo ./server-setup.sh "ssh-ed25519 AAAA... seu@computador"
# Faz: usuário "deploy" só com chave SSH, SSH sem root e sem senha, firewall (22/80/443), fail2ban,
# atualizações de segurança automáticas, swap de 2 GB e Docker.
# NÃO foi executado ainda (sem acesso a um servidor). Leia antes de rodar.
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "Rode como root (sudo)."; exit 1; }
PUBKEY="${1:?Informe a chave pública SSH entre aspas (conteúdo do arquivo .pub).}"
USER_NAME=deploy

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -y upgrade
apt-get -y install ufw fail2ban unattended-upgrades ca-certificates curl gnupg git

# --- usuário de deploy: sem senha, só chave SSH ---
id "$USER_NAME" &>/dev/null || adduser --disabled-password --gecos "" "$USER_NAME"
install -d -m 700 -o "$USER_NAME" -g "$USER_NAME" "/home/$USER_NAME/.ssh"
touch "/home/$USER_NAME/.ssh/authorized_keys"
grep -qxF "$PUBKEY" "/home/$USER_NAME/.ssh/authorized_keys" || echo "$PUBKEY" >> "/home/$USER_NAME/.ssh/authorized_keys"
chmod 600 "/home/$USER_NAME/.ssh/authorized_keys"
chown "$USER_NAME:$USER_NAME" "/home/$USER_NAME/.ssh/authorized_keys"
# Sem senha de login, o sudo precisa ser sem senha; o acesso continua protegido pela chave SSH.
echo "$USER_NAME ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-$USER_NAME"
chmod 440 "/etc/sudoers.d/90-$USER_NAME"

# --- SSH: sem root e sem senha ---
cat > /etc/ssh/sshd_config.d/99-hardening.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
EOF
sshd -t
systemctl reload ssh

# --- firewall: só SSH, HTTP e HTTPS (o banco e o backend nem publicam portas) ---
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

# --- bloqueio de tentativas de força bruta no SSH (a jaula sshd já vem ativa no Ubuntu) ---
systemctl enable --now fail2ban

# --- atualizações de segurança automáticas ---
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

# --- swap de 2 GB (evita o sistema matar o Java por falta de memória em picos) ---
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# --- Docker (repositório oficial) ---
if ! command -v docker &>/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
usermod -aG docker "$USER_NAME"

cat <<EOF

Pronto. ANTES de fechar esta sessão, abra OUTRO terminal e confirme que o acesso funciona:
    ssh $USER_NAME@IP_DO_SERVIDOR
Só depois feche a sessão de root. (O login como root e por senha foi desativado.)
EOF
