#!/usr/bin/env bash
# Maven deste projeto, isolado da configuração global da máquina:
# - JDK 21 do sdkman (o JDK do sistema não tem javac);
# - desativa o perfil "cadastro" do settings global (repositórios com erro de certificado/intranet);
# - usa o truststore do sistema para o Java confiar nos certificados do Maven Central.
# Uso: ./mvn.sh test | ./mvn.sh spring-boot:test-run
set -euo pipefail
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME_OVERRIDE:-$HOME/.sdkman/candidates/java/21.0.9-amzn}"
export PATH="$JAVA_HOME/bin:$PATH"
export MAVEN_OPTS="-Djavax.net.ssl.trustStore=/etc/ssl/certs/java/cacerts -Djavax.net.ssl.trustStorePassword=changeit ${MAVEN_OPTS:-}"
exec mvn -s .mvn/settings.xml -P '!cadastro' -B "$@"
