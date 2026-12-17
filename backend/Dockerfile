# Build backend Go menjadi satu binary statis, lalu jalankan di image kecil.
FROM golang:1.27-alpine AS build

WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
RUN CGO_ENABLED=0 go build -o /server .

FROM alpine:3.22

RUN apk add --no-cache ca-certificates
WORKDIR /app
COPY --from=build /server /app/server

ENV PORT=8080
EXPOSE 8080
CMD ["/app/server"]
