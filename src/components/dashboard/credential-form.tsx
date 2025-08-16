'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import { useAuth } from '@/contexts/auth-provider';
import { db } from '@/lib/firebase';
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import type { Credential } from '@/lib/types';
import { encrypt, arrayBufferToBase64 } from '@/lib/crypto';
import { PasswordGenerator } from '../password-generator';
import { ScrollArea } from '../ui/scroll-area';
import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

const formSchema = z.object({
  website: z.string().url({ message: 'Please enter a valid URL.' }),
  username: z.string().min(1, 'Username is required.'),
  password: z.string().min(1, 'Password is required.'),
  notes: z.string().optional(),
});

interface CredentialFormProps {
  credential?: Credential | null;
  onFinished: () => void;
}

export function CredentialForm({ credential, onFinished }: CredentialFormProps) {
  const { user, masterKey } = useAuth();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      website: credential?.website || '',
      username: credential?.username || '',
      password: '',
      notes: credential?.notes || '',
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'You must be logged in.',
      });
      return;
    }
    
    // Special handling for admin user for testing
    if (user.email === 'admin@example.com') {
        try {
            const dataToSave = {
              userId: user.uid,
              website: values.website,
              username: values.username,
              password: values.password, // Storing plaintext for admin
              iv: 'admin_iv', // Dummy IV for admin
              notes: values.notes || '',
              updatedAt: serverTimestamp(),
            };
            if (credential) {
                const credRef = doc(db, 'credentials', credential.id!);
                await updateDoc(credRef, dataToSave);
                toast({ title: 'Credential updated for admin!' });
            } else {
                await addDoc(collection(db, 'credentials'), {
                    ...dataToSave,
                    createdAt: serverTimestamp()
                });
                toast({ title: 'Credential added for admin!' });
            }
            onFinished();
        } catch (error) {
            console.error(error);
            toast({
              variant: 'destructive',
              title: 'Something went wrong',
              description: 'Could not save the credential for admin.',
            });
        }
        return;
    }


    if (!masterKey) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'You must have your vault unlocked to save credentials.',
      });
      return;
    }

    try {
      const { encryptedData, iv } = await encrypt(values.password, masterKey);
      const dataToSave = {
        userId: user.uid,
        website: values.website,
        username: values.username,
        password: arrayBufferToBase64(encryptedData),
        iv: arrayBufferToBase64(iv),
        notes: values.notes || '',
        updatedAt: serverTimestamp(),
      };

      if (credential) {
        // Update existing credential
        const credRef = doc(db, 'credentials', credential.id!);
        await updateDoc(credRef, dataToSave);
        toast({ title: 'Credential updated successfully!' });
      } else {
        // Add new credential
        await addDoc(collection(db, 'credentials'), {
            ...dataToSave,
            createdAt: serverTimestamp()
        });
        toast({ title: 'Credential added successfully!' });
      }
      onFinished();
    } catch (error) {
      console.error(error);
      toast({
        variant: 'destructive',
        title: 'Something went wrong',
        description: 'Could not save the credential. Please try again.',
      });
    }
  }

  return (
    <ScrollArea className="max-h-[70vh] w-full">
      <div className="pr-6">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="website"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Website</FormLabel>
                  <FormControl>
                    <Input placeholder="https://example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="username"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Username or Email</FormLabel>
                  <FormControl>
                    <Input placeholder="user@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        {...field}
                      />
                    </FormControl>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 text-muted-foreground"
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <PasswordGenerator onPasswordGenerated={(p) => form.setValue('password', p, { shouldValidate: true })} />
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes (optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Any notes, security questions, etc." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? 'Saving...' : 'Save Credential'}
            </Button>
          </form>
        </Form>
      </div>
    </ScrollArea>
  );
}
