# One image: Express API + built React (/) + built Angular (/angular/)
FROM node:22-alpine AS build
WORKDIR /app
COPY client-react/package*.json client-react/
RUN npm --prefix client-react ci
COPY client-angular/package*.json client-angular/
RUN npm --prefix client-angular ci
COPY client-react client-react
COPY client-angular client-angular
RUN npm --prefix client-react run build && npm --prefix client-angular run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY server/package*.json server/
RUN npm --prefix server ci --omit=dev
COPY server server
COPY --from=build /app/client-react/dist client-react/dist
COPY --from=build /app/client-angular/dist client-angular/dist
EXPOSE 5000
CMD ["node", "server/src/index.js"]
