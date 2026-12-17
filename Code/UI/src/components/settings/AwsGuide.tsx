'use client';
import type { AwsSignIn } from '@/lib/types';
import { Card } from '@/components/ui/primitives';

const CertificateSteps = () => (
  <ol className="set-steps">
    <li><b>Certificate folder:</b> the folder with the files you downloaded when the thing was created (certificate, private key, AmazonRootCA1).</li>
    <li><b>AWS IoT address:</b> AWS IoT Core → <b>Connect → Domain configurations</b>. It is the address the PLC connects to.</li>
  </ol>
);
const AccessKeySteps = () => (
  <ol className="set-steps">
    <li>AWS console → <b>IAM → Users → Create user</b>, without console access.</li>
    <li>Open the user. <b>Add permissions → Create inline policy</b>. Allow <b>iot:GetThingShadow</b> and <b>iot:UpdateThingShadow</b> for this thing.</li>
    <li><b>Security credentials → Create access key → Application running outside AWS</b>.</li>
    <li>Copy both keys into this page. AWS shows the secret key <b>only once</b>.</li>
  </ol>
);

/** Where to find the AWS values. */
export function AwsGuide({ signIn }: { signIn: AwsSignIn }) {
  const certificate = signIn === 'certificate';
  return (
    <Card title="WHERE TO FIND THESE">
      {certificate ? <CertificateSteps /> : <AccessKeySteps />}
      <div className="as" style={{ marginTop: 14 }}>{certificate ? 'The private key stays in its folder. The app only remembers where it is.' : 'The keys are stored in Windows Credential Manager for this Windows user.'}</div>
    </Card>
  );
}
