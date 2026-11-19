/**
 * A throwaway certificate and its key for the TLS stand-ins of the tests (wire.test.ts): self-signed, as a
 * printer's is, and it protects nothing — it is in the repository on purpose, and nothing but a test may use it.
 */
export const STAND_IN_KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgFG7kDXibKc5pvCrZ
8+Wf8/wUkuPsadX6h21T7S6adGChRANCAASGEpkUMwIgEgjFi0af5+y54phdhJnI
WfXMvgnTLTh2I4oRhpZ0nTjfk8Br+FQOMEFiy9ldY8cdAH4mQMVFOQb7
-----END PRIVATE KEY-----
`;

export const STAND_IN_CERT = `-----BEGIN CERTIFICATE-----
MIIBoDCCAUWgAwIBAgIUBIw8ykaH2qs3eEKKDgMN8Cgfjc8wCgYIKoZIzj0EAwIw
JDEiMCAGA1UEAwwZcm9ib3Qtc3R1ZGlvLXRlc3QtcHJpbnRlcjAgFw0yNjExMTkx
MTE1MzVaGA8yMTI2MTAyNjExMTUzNVowJDEiMCAGA1UEAwwZcm9ib3Qtc3R1ZGlv
LXRlc3QtcHJpbnRlcjBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABIYSmRQzAiAS
CMWLRp/n7LnimF2EmchZ9cy+CdMtOHYjihGGlnSdON+TwGv4VA4wQWLL2V1jxx0A
fiZAxUU5BvujUzBRMB0GA1UdDgQWBBRkAXOCrS/YDEzCt9/RE244DkuLADAfBgNV
HSMEGDAWgBRkAXOCrS/YDEzCt9/RE244DkuLADAPBgNVHRMBAf8EBTADAQH/MAoG
CCqGSM49BAMCA0kAMEYCIQC+hhu7bRx9HdSJ2ypi2f1kHmbxTAuRdwC0z8znNt6Q
qwIhAJ3pGUDPO1yJOwbufd5fkWurzOE/TZxGzVeulXW85DE3
-----END CERTIFICATE-----
`;
