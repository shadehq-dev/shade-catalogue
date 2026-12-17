# SHADE's module catalogue as a static site: the repo root is the catalogue
# (signed index.json, revocations.json, packages/, flavours/, sample/), served
# as-is so instances fetch the signed files at their exact paths. Coolify
# builds this on every push, so a publication is live within a minute.
FROM caddy:2-alpine
COPY . /srv/catalogue
COPY Caddyfile /etc/caddy/Caddyfile
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost/index.json >/dev/null || exit 1
