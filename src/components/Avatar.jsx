import { initials } from '../utils/format.js';

export default function Avatar({ user, size = 48 }) {
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {user?.avatar ? <img src={user.avatar} alt="" /> : initials(user?.name)}
    </div>
  );
}
