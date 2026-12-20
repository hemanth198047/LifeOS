import { useState } from 'react';
import { Anchor, Button, Container, Group, Paper, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { ApiError, login, register } from '../api';
import { Logo } from '../components/Logo';
import { LoginCast } from '../components/LoginCast';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const form = useForm({
    initialValues: { displayName: '', email: '', password: '' },
    validate: {
      email: (v) => (/^\S+@\S+\.\S+$/.test(v) ? null : 'Enter a valid email'),
      password: (v) => (mode === 'register' && v.length < 10 ? 'Use at least 10 characters' : v ? null : 'Required'),
      displayName: (v) => (mode === 'register' && !v.trim() ? 'Required' : null),
    },
  });

  async function submit(v: typeof form.values) {
    setBusy(true);
    try {
      if (mode === 'login') await login(v.email, v.password);
      else await register(v);
    } catch (e) {
      const err = e as ApiError;
      if (err.fields) form.setErrors(err.fields);
      notifications.show({ color: 'red', title: mode === 'login' ? 'Sign-in failed' : 'Could not create account', message: err.message });
    } finally { setBusy(false); }
  }

  return (
    <Container size={420} my={80}>
      <LoginCast />
      <Group justify="center" mb="xs"><Logo height={72} /></Group>
      <Text c="dimmed" ta="center" mb="lg">Organize Your Day. Transform Your Life.</Text>
      <Paper withBorder p="xl" radius="md">
        <form onSubmit={form.onSubmit(submit)}>
          <Stack>
            {mode === 'register' && <TextInput label="Your name" autoComplete="name" {...form.getInputProps('displayName')} />}
            <TextInput label="Email" autoComplete="email" {...form.getInputProps('email')} />
            <PasswordInput label="Password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} {...form.getInputProps('password')} />
            <Button type="submit" loading={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</Button>
          </Stack>
        </form>
        <Text ta="center" size="sm" mt="md">
          {mode === 'login' ? 'New here? ' : 'Already have an account? '}
          <Anchor component="button" type="button" onClick={() => { form.clearErrors(); setMode(mode === 'login' ? 'register' : 'login'); }}>
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </Anchor>
        </Text>
      </Paper>
    </Container>
  );
}
