# LP Rio Piranhas — site estático (HTML/CSS/JS) servido pelo Nginx
FROM nginx:1.27-alpine

# Configuração do servidor (compressão gzip + cache das imagens)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Arquivos do site
RUN rm -rf /usr/share/nginx/html/*
COPY index.html styles.css script.js /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
