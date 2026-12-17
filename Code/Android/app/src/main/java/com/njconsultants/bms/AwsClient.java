package com.njconsultants.bms;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Base64;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;

/**
 * The AWS IoT device shadow over HTTPS, signed in with the thing's certificate.
 * Plain Java (no Android classes), so it can also be run on a PC.
 * Same two calls as the PC backend: read the shadow, publish to its update topic.
 */
final class AwsClient {

    static final class AwsException extends IOException {
        AwsException(String message) {
            super(message);
        }
    }

    private static final String ENDPOINT_PATTERN = "[a-z0-9]+-ats\\.iot\\.[a-z0-9-]+\\.amazonaws\\.com";
    private static final String THING_PATTERN = "[A-Za-z0-9:_-]{1,128}";
    private static final String NO_CONNECTION = "Cannot reach AWS. Check the internet connection.";
    private static final int TIMEOUT_MS = 8000;

    private final String base;
    private final String thing;
    private final SSLContext tls;

    AwsClient(String endpoint, String thing, String certificatePem, String privateKeyPem)
            throws GeneralSecurityException, IOException {
        if (!endpoint.matches(ENDPOINT_PATTERN) || !thing.matches(THING_PATTERN)) {
            throw new GeneralSecurityException("Not an AWS IoT address or thing name");
        }
        this.thing = thing;
        this.base = "https://" + endpoint + ":8443";

        Certificate certificate = CertificateFactory.getInstance("X.509")
                .generateCertificate(new ByteArrayInputStream(certificatePem.getBytes(StandardCharsets.US_ASCII)));
        KeyStore store = KeyStore.getInstance("PKCS12");
        store.load(null, null);
        store.setKeyEntry("aws", readPrivateKey(privateKeyPem), new char[0], new Certificate[]{certificate});
        KeyManagerFactory keys = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        keys.init(store, new char[0]);
        tls = SSLContext.getInstance("TLS");
        tls.init(keys.getKeyManagers(), null, null);  // server checked against the system's trusted roots
    }

    /** AWS gives "RSA PRIVATE KEY" (PKCS#1); Java reads PKCS#8, which is the same bytes in a small wrapper. */
    static PrivateKey readPrivateKey(String pem) throws GeneralSecurityException {
        boolean pkcs1 = pem.contains("BEGIN RSA PRIVATE KEY");
        byte[] der = Base64.getMimeDecoder().decode(pem.replaceAll("-----[^-]+-----", ""));
        if (pkcs1) {
            byte[] version = {0x02, 0x01, 0x00};
            byte[] rsaAlgorithm = {0x30, 0x0d, 0x06, 0x09, 0x2a, (byte) 0x86, 0x48, (byte) 0x86,
                    (byte) 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00};
            der = tag(0x30, join(version, rsaAlgorithm, tag(0x04, der)));
        }
        return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(der));
    }

    private static byte[] tag(int tag, byte[] body) {
        int n = body.length;
        byte[] header = n < 128 ? new byte[]{(byte) tag, (byte) n}
                : n < 256 ? new byte[]{(byte) tag, (byte) 0x81, (byte) n}
                : new byte[]{(byte) tag, (byte) 0x82, (byte) (n >> 8), (byte) n};
        return join(header, body);
    }

    private static byte[] join(byte[]... parts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] part : parts) {
            out.write(part, 0, part.length);
        }
        return out.toByteArray();
    }

    String getShadow() throws IOException {
        return request("GET", "/things/" + thing + "/shadow", null);
    }

    /** Publish to the same topic the PLC uses. AWS passes "desired" values on to the PLC. */
    void publishUpdate(String json) throws IOException {
        String topic = URLEncoder.encode("$aws/things/" + thing + "/shadow/update", "UTF-8");
        request("POST", "/topics/" + topic + "?qos=1", json);
    }

    private String request(String method, String path, String body) throws IOException {
        HttpsURLConnection connection;
        int status;
        try {
            connection = (HttpsURLConnection) new URL(base + path).openConnection();
            connection.setSSLSocketFactory(tls.getSocketFactory());
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setRequestMethod(method);
            if (body != null) {
                connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }
            status = connection.getResponseCode();
        } catch (IOException e) {
            throw new AwsException(NO_CONNECTION);
        }
        if (status == 403) {
            throw new AwsException("AWS refused access. Check the certificate's IoT policy.");
        }
        if (status == 404) {
            throw new AwsException("No shadow found for " + thing + ".");
        }
        if (status != 200) {
            throw new AwsException("AWS error " + status);
        }
        try (InputStream in = connection.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            for (int n; (n = in.read(buffer)) > 0; ) {
                out.write(buffer, 0, n);
            }
            return out.toString("UTF-8");
        } catch (IOException e) {
            throw new AwsException(NO_CONNECTION);
        }
    }
}
