FROM apify/actor-node-playwright-chrome:22
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npx playwright install chromium && npm cache clean --force
COPY . ./
CMD ["npm","start"]
