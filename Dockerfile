# ---- Frontend build ----
FROM node:22-alpine AS web
WORKDIR /src
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_BRAND=GameArena
ENV VITE_BRAND=$VITE_BRAND
RUN npm run build

# ---- Backend build ----
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/ backend/
COPY frontend/src/games/solo/words/fiveLetter.json frontend/src/games/solo/words/fiveLetter.json
RUN dotnet publish backend/GameArena.API -c Release -o /out

# ---- Runtime ----
FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=build /out/ ./
COPY --from=web /src/dist/ wwwroot/
ENV ASPNETCORE_HTTP_PORTS=8080
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "GameArena.API.dll"]
