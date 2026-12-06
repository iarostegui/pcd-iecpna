FROM node:22-bookworm-slim AS frontend
WORKDIR /src
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM composer:2 AS composer

FROM php:8.2-cli-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl libicu-dev libonig-dev xz-utils \
    && docker-php-ext-install intl mbstring pdo_mysql \
    && rm -rf /var/lib/apt/lists/*
COPY --from=composer /usr/bin/composer /usr/local/bin/composer
WORKDIR /pcd/backend
COPY backend/composer.* ./
COPY backend/src ./src
RUN COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --no-interaction --prefer-dist --no-progress
COPY backend/public ./public
WORKDIR /pcd
COPY database/referencias/ubigeo-20261104 ./database/referencias/ubigeo-20261104
COPY scripts/i02/importar-ubigeo.php ./scripts/i02/
COPY scripts/bootstrap-provision.php scripts/local/router.php ./
COPY scripts/local/auditar-fechas.php ./scripts/local/
RUN mv bootstrap-provision.php scripts/
COPY --from=frontend /src/dist ./www
USER www-data
CMD ["php", "-S", "0.0.0.0:8080", "-t", "/pcd/www", "/pcd/router.php"]
