import { useEffect } from 'react';
import { AppState, StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { focusManager, QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { recapSchema, roomsResponseSchema, snapshotSchema, type Capacity } from '@night/shared';
import { z } from 'zod';
import { ApiError } from './api';
import { exportRecapPdf } from './export';
import { RecapScreen, RoomScreen, roomKey } from './Room';
import { message, SessionProvider, useSession } from './session';
import { LobbyScreen, LoginScreen } from './Welcome';
import { AboutScreen } from './About';
import { BrandLaunch } from './BrandLaunch';
import { colors } from './ui';

type Routes = {
  Login: undefined;
  Lobby: undefined;
  Room: { roomId: string };
  Recap: { roomId: string };
  About: undefined;
};

const Stack = createNativeStackNavigator<Routes>();
const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 2_000, retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status < 500) } },
});
const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.canvas, card: colors.panel, border: colors.border, primary: colors.gold, text: colors.text },
};

function LoginRoute() {
  const auth = useSession();
  return <LoginScreen busy={auth.busy} error={auth.error} onLogin={auth.login} />;
}

function LobbyRoute({ navigation }: NativeStackScreenProps<Routes, 'Lobby'>) {
  const auth = useSession();
  const queryClient = useQueryClient();
  const userId = auth.session?.userId ?? '';
  const lobbyKey = ['lobby', userId];
  const lobby = useQuery({
    queryKey: lobbyKey,
    queryFn: ({ signal }) => auth.request('/rooms', roomsResponseSchema, undefined, signal),
    enabled: !!userId,
    refetchInterval: 15_000,
  });
  useEffect(() => navigation.addListener('focus', () => { void lobby.refetch(); }), [lobby.refetch, navigation]);

  const enter = useMutation({
    mutationFn: (input: { capacity: Capacity } | { code: string }) => auth.request(
      'capacity' in input ? '/rooms' : '/rooms/join', snapshotSchema, input,
    ),
    onSuccess: (value) => {
      queryClient.setQueryData(roomKey(userId, value.id), value);
      void queryClient.invalidateQueries({ queryKey: lobbyKey });
      navigation.navigate('Room', { roomId: value.id });
    },
  });
  async function accept(input: { capacity: Capacity } | { code: string }) {
    if (enter.isPending) return false;
    try {
      await enter.mutateAsync(input);
      return true;
    } catch {
      return false;
    }
  }

  return <LobbyScreen rooms={lobby.data?.rooms ?? []} loading={lobby.isPending} refreshing={lobby.isFetching && !lobby.isPending}
    error={enter.error ? message(enter.error) : lobby.error ? message(lobby.error) : ''}
    busy={enter.isPending} onRefresh={() => { enter.reset(); void lobby.refetch(); }}
    onCreate={(capacity) => accept({ capacity })} onJoin={(code) => accept({ code })}
    onOpen={(room) => navigation.navigate(room.phase === 'ENDED' ? 'Recap' : 'Room', { roomId: room.id })}
    onLogout={auth.logout}
    onAbout={() => navigation.navigate('About')}
    onRename={async (room, suffix) => {
      const next = await auth.request(`/rooms/${room.id}/title`, snapshotSchema, { suffix }, undefined, 'PATCH');
      queryClient.setQueryData(roomKey(userId, room.id), next);
      await lobby.refetch();
    }}
    onExport={async (room) => {
      const recap = await auth.request(`/rooms/${room.id}/recap`, recapSchema);
      await exportRecapPdf(recap);
    }}
    onDelete={async (room) => {
      await auth.request(`/rooms/${room.id}/record`, z.undefined(), undefined, undefined, 'DELETE');
      queryClient.removeQueries({ queryKey: roomKey(userId, room.id), exact: true });
      queryClient.removeQueries({ queryKey: ['recap', userId, room.id], exact: true });
      await lobby.refetch();
    }} />;
}

function RoomRoute({ navigation, route }: NativeStackScreenProps<Routes, 'Room'>) {
  return <RoomScreen roomId={route.params.roomId} onBack={navigation.goBack}
    onRecap={() => navigation.navigate('Recap', { roomId: route.params.roomId })} />;
}

function RecapRoute({ navigation, route }: NativeStackScreenProps<Routes, 'Recap'>) {
  return <RecapScreen roomId={route.params.roomId} onBack={navigation.goBack} />;
}

function AboutRoute({ navigation }: NativeStackScreenProps<Routes, 'About'>) {
  return <AboutScreen onBack={navigation.goBack} />;
}

function RoutesView() {
  const { ready, session } = useSession();
  return <View style={{ flex: 1 }}>
    {ready && <NavigationContainer theme={theme}>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
        {session ? <>
          <Stack.Screen name="Lobby" component={LobbyRoute} />
          <Stack.Screen name="Room" component={RoomRoute} />
          <Stack.Screen name="Recap" component={RecapRoute} />
          <Stack.Screen name="About" component={AboutRoute} />
        </> : <Stack.Screen name="Login" component={LoginRoute} />}
      </Stack.Navigator>
    </NavigationContainer>}
    <BrandLaunch ready={ready} />
  </View>;
}

export default function App() {
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => listener.remove();
  }, []);
  return <SafeAreaProvider>
    <StatusBar barStyle="dark-content" />
    <QueryClientProvider client={client}>
      <SessionProvider><RoutesView /></SessionProvider>
    </QueryClientProvider>
  </SafeAreaProvider>;
}
