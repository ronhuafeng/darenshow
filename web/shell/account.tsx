import { allows, type Role } from '../../src/operations/define.ts';
import { Button, CloseButton, Submit } from '../shared/elements.tsx';
import { Form, Pick } from '../shared/form.tsx';
import { Sheet } from '../shared/sheet.tsx';
import { connectOther, signOut, switchOrganization } from '../state/remote.ts';
import { useStudio } from '../state/studio.ts';

const roleNames: Record<Role, string> = {
  viewer: '只读成员',
  reviewer: '评审',
  operator: '运营',
  admin: '管理员',
};

export function AccountSheet() {
  const { remote } = useStudio();
  if (!remote) return null;
  const { user, organization, organizations, role } = remote;
  return (
    <Sheet
      title="账号"
      size="compact"
      foot={
        <>
          <Button onClick={signOut}>退出登录</Button>
          <CloseButton>完成</CloseButton>
        </>
      }
    >
      <p>
        <b>{user.name}</b>
        <br />
        {organization.name} · {roleNames[role]}
      </p>
      {organizations.length > 1 && (
        <Form
          id="organization"
          onSubmit={(v) => switchOrganization(Number(v('organization')))}
        >
          <Pick
            label="所在组织"
            name="organization"
            defaultValue={organization.id}
            options={organizations.map((o) => [o.id, o.name] as const)}
          />
          <Submit form="organization">切换</Submit>
        </Form>
      )}
      {allows(role, 'operator') && (
        <div className="block">
          <h3>连接其他助手</h3>
          <p>
            支持 MCP
            的工具可以用这份连接信息操作当前项目，权限不超过你和项目的授权等级。
          </p>
          <div className="actions">
            <Button onClick={connectOther}>生成连接信息</Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
