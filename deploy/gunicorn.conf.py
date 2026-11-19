bind = '127.0.0.1:17680'
workers = 2
forwarded_allow_ips = '127.0.0.1'
secure_scheme_headers = {'X-FORWARDED-PROTO':'https'}
accesslog = '-'
errorlog = '-'
