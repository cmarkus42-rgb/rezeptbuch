# Datenbank (PocketBase) mit Migrationen, Regeln, Beispielen, Warenkunde und Kochschule
FROM alpine:3.23 AS hole
ARG TARGETARCH
ARG VERSION=0.40.6
ARG SUMME_amd64=0e1f609158ed945f809f8a02ae012aa0427129c66ebb63c1aee76f2c0309373f
ARG SUMME_arm64=d22c66ceb67ca92b7d767f36d826e848a276bcfa3c197ead20bf87c42208984f
RUN eval "summe=\$SUMME_$TARGETARCH" \
 && wget -qO pb.zip "https://github.com/pocketbase/pocketbase/releases/download/v$VERSION/pocketbase_${VERSION}_linux_$TARGETARCH.zip" \
 && echo "$summe  pb.zip" | sha256sum -c - && unzip -q pb.zip pocketbase -d /

FROM alpine:3.23
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 1000 buch && install -d -o buch /daten
COPY --from=hole /pocketbase /usr/local/bin/pocketbase
COPY docker/buch-db.sh /usr/local/bin/buch-db
COPY store/pb_migrations /buch/pb_migrations
COPY store/pb_hooks /buch/pb_hooks
COPY store/beispiele.json store/warenkunde.json store/kochschule.json /buch/
USER buch
VOLUME /daten
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=1s CMD wget -qO /dev/null http://127.0.0.1:8090/api/health || exit 1
ENTRYPOINT ["buch-db"]
CMD ["serve", "--http=0.0.0.0:8090"]
