# The backend and the CLI, which loads the content.
FROM golang:1.25-alpine AS build
WORKDIR /src
COPY go.work go.work.sum ./
COPY apps/back/go.mod apps/back/go.sum apps/back/
COPY apps/cli/go.mod apps/cli/go.sum apps/cli/
COPY libs/apikey/go.mod libs/apikey/
COPY libs/canon/go.mod libs/canon/
COPY libs/db/go.mod libs/db/go.sum libs/db/
COPY libs/env/go.mod libs/env/
COPY libs/images/go.mod libs/images/go.sum libs/images/
RUN go mod download
COPY libs libs
COPY apps/back apps/back
COPY apps/cli apps/cli
RUN CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /out/ ./apps/back ./apps/cli

FROM alpine:3.23
COPY --from=build /out/ /usr/local/bin/
USER nobody
CMD ["back"]
