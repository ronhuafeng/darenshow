import { useEffect, useState } from 'react';
import { PRODUCT } from '../../src/domain/format.ts';
import { allows } from '../../src/operations/define.ts';
import logo from '../art/logo.svg';
import { Button } from '../shared/elements.tsx';
import { Field, Form } from '../shared/form.tsx';
import { openProjectEditor } from '../state/projects.ts';
import { enter, signIn, signOut } from '../state/remote.ts';
import { serverMode, useStudio } from '../state/studio.ts';
import { App, Toast } from './app.tsx';
import { OpenSheet } from './sheets.tsx';

function Login() {
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <h1>登录{PRODUCT}</h1>
      <Form
        id="login"
        className="pile"
        onSubmit={(v) => {
          setBusy(true);
          signIn(v('email'), v('password')).catch((e: unknown) => {
            setBusy(false);
            setProblem(e instanceof Error ? e.message : '登录没有完成。');
          });
        }}
      >
        <Field label="邮箱" name="email" type="email" autoComplete="username" />
        <Field
          label="密码"
          name="password"
          type="password"
          autoComplete="current-password"
        />
        {problem && (
          <p role="alert" className="notice">
            {problem}
          </p>
        )}
        <div className="actions">
          <Button kind="primary" type="submit" disabled={busy}>
            {busy ? '正在登录' : '登录'}
          </Button>
        </div>
      </Form>
      <small>没有账号或忘记密码，请找你所在组织的管理员。</small>
    </>
  );
}

/** 服务端模式先登录；演示模式直接打开。 */
export function Entry() {
  const { gate, remote, sheet } = useStudio();
  useEffect(() => {
    if (serverMode) void enter();
  }, []);
  if (gate === null) return <App />;
  return (
    <main className="entry">
      <img src={logo} alt="" width="48" height="48" />
      {gate === 'checking' && <p role="status">正在打开</p>}
      {gate === 'login' && <Login />}
      {gate === 'unreachable' && (
        <>
          <h1>连不上服务</h1>
          <p>你的内容保存在服务端，没有受影响。请稍后再试。</p>
          <div className="actions">
            <Button kind="primary" onClick={() => void enter()}>
              再试一次
            </Button>
          </div>
        </>
      )}
      {gate === 'empty' && (
        <>
          <h1>还没有你能看的项目</h1>
          <p>请项目负责人把你加入项目。</p>
          <div className="actions">
            {remote && allows(remote.role, 'operator') && (
              <Button kind="primary" onClick={() => openProjectEditor(false)}>
                新建项目
              </Button>
            )}
            <Button onClick={signOut}>退出登录</Button>
          </div>
        </>
      )}
      {sheet && <OpenSheet sheet={sheet} />}
      <Toast />
    </main>
  );
}
