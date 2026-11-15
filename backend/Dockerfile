# Backend: constrói o jar e roda só com o JRE, sem root.
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
# Os testes usam PostgreSQL embutido e rodam no CI, não aqui.
RUN mvn -B -q -DskipTests package

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 --no-create-home app
WORKDIR /app
COPY --from=build /src/target/contador-backend-*.jar app.jar
USER app
EXPOSE 8080
# Heap proporcional ao limite de memória do contêiner.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65 -XX:+UseSerialGC"
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
